// WebGPU-Bloom als Post-Process über einem 2D-Canvas:
// Upload -> Bright-Pass -> Downsample-Kette -> Upsample-Kette -> Screen-Composite.
import { mipSizes } from './mips.js';

const LEVELS = 6;
const HDR = 'rgba16float';

const WGSL = /* wgsl */ `
struct Params { texel: vec2f, threshold: f32, intensity: f32 }
@group(0) @binding(0) var<uniform> p: Params;
@group(0) @binding(1) var samp: sampler;
@group(0) @binding(2) var a: texture_2d<f32>;
@group(0) @binding(3) var b: texture_2d<f32>;

struct V { @builtin(position) pos: vec4f, @location(0) uv: vec2f }

@vertex fn vs(@builtin(vertex_index) i: u32) -> V {
  let uv = vec2f(f32((i << 1u) & 2u), f32(i & 2u));
  return V(vec4f(uv * vec2f(2.0, -2.0) + vec2f(-1.0, 1.0), 0.0, 1.0), uv);
}

fn tap(uv: vec2f, x: f32, y: f32) -> vec3f {
  return textureSampleLevel(a, samp, uv + p.texel * vec2f(x, y), 0.0).rgb;
}

fn box4(uv: vec2f) -> vec3f {
  return (tap(uv, -1.0, -1.0) + tap(uv, 1.0, -1.0) + tap(uv, -1.0, 1.0) + tap(uv, 1.0, 1.0)) * 0.25;
}

fn tent(uv: vec2f) -> vec3f {
  var c = tap(uv, 0.0, 0.0) * 4.0;
  c += (tap(uv, -1.0, 0.0) + tap(uv, 1.0, 0.0) + tap(uv, 0.0, -1.0) + tap(uv, 0.0, 1.0)) * 2.0;
  c += tap(uv, -1.0, -1.0) + tap(uv, 1.0, -1.0) + tap(uv, -1.0, 1.0) + tap(uv, 1.0, 1.0);
  return c / 16.0;
}

// Weiche Schwelle: nur helle Linien und Kerne glühen, der Nebel bleibt ruhig.
@fragment fn bright(v: V) -> @location(0) vec4f {
  let c = box4(v.uv);
  let peak = max(c.r, max(c.g, c.b));
  let weight = smoothstep(p.threshold, p.threshold + 0.25, peak);
  return vec4f(c * weight, 1.0);
}

@fragment fn down(v: V) -> @location(0) vec4f {
  return vec4f(box4(v.uv), 1.0);
}

@fragment fn up(v: V) -> @location(0) vec4f {
  return vec4f(tent(v.uv) + textureSampleLevel(b, samp, v.uv, 0.0).rgb, 1.0);
}

@fragment fn composite(v: V) -> @location(0) vec4f {
  let scene = textureSampleLevel(a, samp, v.uv, 0.0).rgb;
  let glow = textureSampleLevel(b, samp, v.uv, 0.0).rgb * p.intensity / ${LEVELS}.0;
  return vec4f(1.0 - (1.0 - scene) * (1.0 - clamp(glow, vec3f(0.0), vec3f(1.0))), 1.0);
}
`;

// Liefert null, wenn WebGPU fehlt oder die Initialisierung scheitert: der Aufrufer bleibt beim 2D-Bild.
export async function createBloom(source, target, { threshold = 0.35, onLost } = {}) {
  const adapter = await navigator.gpu?.requestAdapter();
  if (!adapter) return null;
  const device = await adapter.requestDevice();
  const context = target.getContext('webgpu');
  if (!context) return null;

  device.pushErrorScope('validation');
  const format = navigator.gpu.getPreferredCanvasFormat();
  context.configure({ device, format, alphaMode: 'opaque' });

  const { width, height } = source;
  target.width = width;
  target.height = height;

  const texture = (size, textureFormat, usage) => device.createTexture({ size, format: textureFormat, usage });
  const { TEXTURE_BINDING, RENDER_ATTACHMENT, COPY_DST } = GPUTextureUsage;
  const scene = texture([width, height], 'rgba8unorm', TEXTURE_BINDING | RENDER_ATTACHMENT | COPY_DST);
  const sizes = mipSizes(width, height, LEVELS);
  const downs = sizes.map((s) => texture(s, HDR, TEXTURE_BINDING | RENDER_ATTACHMENT));
  const ups = sizes.slice(0, -1).map((s) => texture(s, HDR, TEXTURE_BINDING | RENDER_ATTACHMENT));

  const module = device.createShaderModule({ code: WGSL });
  const sampler = device.createSampler({ magFilter: 'linear', minFilter: 'linear' });
  const bindLayout = device.createBindGroupLayout({
    entries: [
      { binding: 0, visibility: GPUShaderStage.FRAGMENT, buffer: {} },
      { binding: 1, visibility: GPUShaderStage.FRAGMENT, sampler: {} },
      { binding: 2, visibility: GPUShaderStage.FRAGMENT, texture: {} },
      { binding: 3, visibility: GPUShaderStage.FRAGMENT, texture: {} },
    ],
  });
  const layout = device.createPipelineLayout({ bindGroupLayouts: [bindLayout] });
  const pipeline = (entryPoint, targetFormat) => device.createRenderPipeline({
    layout,
    vertex: { module, entryPoint: 'vs' },
    fragment: { module, entryPoint, targets: [{ format: targetFormat }] },
  });
  const pipelines = {
    bright: pipeline('bright', HDR),
    down: pipeline('down', HDR),
    up: pipeline('up', HDR),
    composite: pipeline('composite', format),
  };

  const bind = (a, b, intensity = 0) => {
    const buffer = device.createBuffer({ size: 16, usage: GPUBufferUsage.UNIFORM | GPUBufferUsage.COPY_DST });
    device.queue.writeBuffer(buffer, 0, new Float32Array([1 / a.width, 1 / a.height, threshold, intensity]));
    const group = device.createBindGroup({
      layout: bindLayout,
      entries: [
        { binding: 0, resource: { buffer } },
        { binding: 1, resource: sampler },
        { binding: 2, resource: a.createView() },
        { binding: 3, resource: b.createView() },
      ],
    });
    return { buffer, group };
  };

  const passes = [{ pipeline: pipelines.bright, ...bind(scene, scene), out: downs[0] }];
  for (let i = 1; i < LEVELS; i++) {
    passes.push({ pipeline: pipelines.down, ...bind(downs[i - 1], downs[i - 1]), out: downs[i] });
  }
  for (let i = LEVELS - 2; i >= 0; i--) {
    const smaller = i === LEVELS - 2 ? downs[LEVELS - 1] : ups[i + 1];
    passes.push({ pipeline: pipelines.up, ...bind(smaller, downs[i]), out: ups[i] });
  }
  const final = bind(scene, ups[0]);

  const error = await device.popErrorScope();
  if (error) {
    console.warn(`Bloom deaktiviert: ${error.message}`);
    device.destroy();
    return null;
  }
  device.lost.then(() => onLost?.());

  const draw = (encoder, view, pipe, group) => {
    const pass = encoder.beginRenderPass({ colorAttachments: [{ view, loadOp: 'clear', storeOp: 'store' }] });
    pass.setPipeline(pipe);
    pass.setBindGroup(0, group);
    pass.draw(3);
    pass.end();
  };

  return {
    render(intensity) {
      device.queue.copyExternalImageToTexture({ source }, { texture: scene }, [width, height]);
      device.queue.writeBuffer(final.buffer, 12, new Float32Array([intensity]));
      const encoder = device.createCommandEncoder();
      for (const p of passes) draw(encoder, p.out.createView(), p.pipeline, p.group);
      draw(encoder, context.getCurrentTexture().createView(), pipelines.composite, final.group);
      device.queue.submit([encoder.finish()]);
    },
  };
}
