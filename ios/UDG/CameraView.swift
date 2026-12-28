import AVFoundation
import Metal
import UIKit

/// What the camera sees. With no filter on, the phone shows it by itself, which is as smooth as it gets.
final class CameraView: UIView {
    private let shot: AVCaptureVideoPreviewLayer
    private let look: LookLayer

    init(shot: AVCaptureVideoPreviewLayer, look: LookLayer) {
        self.shot = shot
        self.look = look
        super.init(frame: .zero)
        backgroundColor = .black
        clipsToBounds = true
        isUserInteractionEnabled = false
        shot.videoGravity = .resizeAspectFill
        look.isHidden = true
        layer.addSublayer(shot)
        layer.addSublayer(look)
    }

    @available(*, unavailable)
    required init?(coder: NSCoder) { nil }

    override func layoutSubviews() {
        super.layoutSubviews()
        CATransaction.begin()
        CATransaction.setDisableActions(true)
        shot.frame = bounds
        look.frame = bounds
        look.contentsScale = 2
        look.drawableSize = CGSize(width: max(1, bounds.width * 2), height: max(1, bounds.height * 2))
        CATransaction.commit()
    }
}

/// The camera with a filter on it. The numbers are the same as in src/lib/fx.ts, so the clip comes out like it looked.
final class LookLayer: CAMetalLayer, @unchecked Sendable {
    private struct Look {
        var scale = SIMD2<Float>(1, 1)
        var mirror: Float = 0
        var fx: Float = 0
        var amount: Float = 0
        var vignette: Float = 0
        var time: Float = 0
        /// Which of the two ways of storing color this picture uses.
        var wide: Float = 1
    }

    /// Draws even with no filter on, for a pretend iPhone.
    var always = false
    private var now = Look()
    private var paused = false
    private var shown = false
    private var ink: MTLCommandQueue?
    private var pipe: MTLRenderPipelineState?
    private var cache: CVMetalTextureCache?
    private let began = CACurrentMediaTime()

    override init() {
        super.init()
        guard let gpu = MTLCreateSystemDefaultDevice() else { return }
        device = gpu
        pixelFormat = .bgra8Unorm
        framebufferOnly = true
        isOpaque = true
        ink = gpu.makeCommandQueue()
        CVMetalTextureCacheCreate(nil, nil, gpu, nil, &cache)
        // Built in the background, so opening the camera doesn't wait for it.
        gpu.makeLibrary(source: LookLayer.source, options: nil) { [weak self] library, error in
            guard let library else { return NSLog("camera filters: %@", String(describing: error)) }
            let plan = MTLRenderPipelineDescriptor()
            plan.vertexFunction = library.makeFunction(name: "corner")
            plan.fragmentFunction = library.makeFunction(name: "look")
            plan.colorAttachments[0].pixelFormat = .bgra8Unorm
            let pipe = try? gpu.makeRenderPipelineState(descriptor: plan)
            DispatchQueue.main.async { self?.pipe = pipe }
        }
    }

    override init(layer: Any) { super.init(layer: layer) }

    @available(*, unavailable)
    required init?(coder: NSCoder) { nil }

    func wear(fx: Int, amount: Double, vignette: Double) {
        now.fx = Float(fx)
        now.amount = Float(amount)
        now.vignette = Float(vignette)
        if fx == 0 && !always { show(false) }
    }

    func pause(_ on: Bool) { paused = on }

    private func show(_ on: Bool) {
        guard shown != on else { return }
        shown = on
        DispatchQueue.main.async {
            CATransaction.begin()
            CATransaction.setDisableActions(true)
            self.isHidden = !on
            CATransaction.commit()
        }
    }

    func draw(_ pixels: CVPixelBuffer, mirror: Bool) {
        guard always || now.fx > 0, !paused, let pipe, let cache, drawableSize.width > 1,
              let light = texture(pixels, 0, .r8Unorm, cache), let color = texture(pixels, 1, .rg8Unorm, cache),
              let page = nextDrawable(), let work = ink?.makeCommandBuffer() else { return }
        var look = now
        let shape = Float(CVPixelBufferGetWidth(pixels)) / Float(CVPixelBufferGetHeight(pixels))
        let room = Float(drawableSize.width / drawableSize.height)
        look.scale = shape > room ? SIMD2(room / shape, 1) : SIMD2(1, shape / room)
        look.mirror = mirror ? 1 : 0
        look.time = Float(CACurrentMediaTime() - began)
        let matrix = CVBufferCopyAttachment(pixels, kCVImageBufferYCbCrMatrixKey, nil) as? String
        look.wide = matrix == (kCVImageBufferYCbCrMatrix_ITU_R_601_4 as String) ? 0 : 1
        let pass = MTLRenderPassDescriptor()
        pass.colorAttachments[0].texture = page.texture
        pass.colorAttachments[0].loadAction = .dontCare
        pass.colorAttachments[0].storeAction = .store
        guard let pen = work.makeRenderCommandEncoder(descriptor: pass) else { return }
        pen.setRenderPipelineState(pipe)
        pen.setFragmentTexture(CVMetalTextureGetTexture(light), index: 0)
        pen.setFragmentTexture(CVMetalTextureGetTexture(color), index: 1)
        pen.setFragmentBytes(&look, length: MemoryLayout<Look>.stride, index: 0)
        pen.drawPrimitives(type: .triangleStrip, vertexStart: 0, vertexCount: 4)
        pen.endEncoding()
        work.present(page)
        // The picture has to stay around until it's drawn.
        work.addCompletedHandler { _ in withExtendedLifetime((light, color, pixels)) {} }
        work.commit()
        show(true)
    }

    private func texture(_ pixels: CVPixelBuffer, _ plane: Int, _ kind: MTLPixelFormat, _ cache: CVMetalTextureCache) -> CVMetalTexture? {
        var made: CVMetalTexture?
        CVMetalTextureCacheCreateTextureFromImage(nil, cache, pixels, nil, kind, CVPixelBufferGetWidthOfPlane(pixels, plane), CVPixelBufferGetHeightOfPlane(pixels, plane), plane, &made)
        return made
    }

    private static let source = """
    #include <metal_stdlib>
    using namespace metal;
    struct Corner { float4 at [[position]]; float2 uv; };
    struct Look { float2 scale; float mirror; float fx; float amount; float vignette; float time; float wide; };
    constexpr sampler smooth(filter::linear, address::clamp_to_edge);
    constant float3 GRAY = float3(0.299, 0.587, 0.114);

    vertex Corner corner(uint i [[vertex_id]]) {
      float2 p = float2(i & 1, i >> 1);
      return { float4(p.x * 2.0 - 1.0, 1.0 - p.y * 2.0, 0.0, 1.0), p };
    }

    static float3 seen(texture2d<float> light, texture2d<float> color, float2 uv, float wide) {
      float y = light.sample(smooth, uv).r;
      float2 c = color.sample(smooth, uv).rg - float2(0.5019608);
      float3 hd = float3(y + 1.5748 * c.y, y - 0.187324 * c.x - 0.468124 * c.y, y + 1.8556 * c.x);
      float3 sd = float3(y + 1.402 * c.y, y - 0.344136 * c.x - 0.714136 * c.y, y + 1.772 * c.x);
      return saturate(mix(sd, hd, wide));
    }

    static float3 apply(float3 c, float fx) {
      float luma = dot(c, GRAY);
      if (fx < 0.5) return c;
      if (fx < 1.5) return clamp((c - 0.5) * 1.18 + 0.46, 0.0, 1.0) * float3(0.86, 0.92, 1.05);
      if (fx < 2.5) return mix(c, float3(luma * 1.08, luma * 0.96, luma * 0.78), 0.55) * float3(1.06, 1.0, 0.92);
      if (fx < 3.5) return clamp((c - 0.5) * 1.08 + 0.5, 0.0, 1.0) * float3(0.86, 0.95, 1.12);
      if (fx < 4.5) return float3(luma);
      if (fx < 5.5) return mix(float3(luma), c, 0.72) * 1.06 + 0.04;
      if (fx < 6.5) {
        float3 punched = clamp((c - 0.5) * 1.28 + 0.5, 0.0, 1.0);
        return mix(float3(dot(punched, GRAY)), punched, 1.28);
      }
      if (fx < 7.5) return clamp((c - 0.5) * 1.16 + 0.42, 0.0, 1.0) * float3(0.78, 0.9, 0.74);
      if (fx < 8.5) return clamp(c * 1.12 + 0.04, 0.0, 1.0);
      if (fx < 9.5) return float3(clamp((luma - 0.5) * 1.5 + 0.46, 0.0, 1.0));
      if (fx < 10.5) return mix(float3(luma), c, 0.62) + 0.06;
      return c;
    }

    fragment float4 look(Corner in [[stage_in]], constant Look &look [[buffer(0)]], texture2d<float> light [[texture(0)]], texture2d<float> color [[texture(1)]]) {
      float2 uv = in.uv;
      if (look.mirror > 0.5) uv.x = 1.0 - uv.x;
      uv = (uv - 0.5) * look.scale + 0.5;
      float3 plain = seen(light, color, uv, look.wide);
      float3 c = plain;
      if (look.fx > 10.5) {
        float wobble = sin((uv.y + look.time * 0.8) * 90.0) * 0.004;
        c.r = seen(light, color, uv + float2(0.008 + wobble, 0.0), look.wide).r;
        c.b = seen(light, color, uv - float2(0.008, 0.0), look.wide).b;
        c *= 0.92 + 0.08 * sin(uv.y * 640.0);
      } else if (look.fx > 9.5) {
        c += seen(light, color, uv + float2(0.004, 0.0), look.wide) + seen(light, color, uv - float2(0.004, 0.0), look.wide);
        c += seen(light, color, uv + float2(0.0, 0.004), look.wide) + seen(light, color, uv - float2(0.0, 0.004), look.wide);
        c /= 5.0;
      }
      float grain = fract(sin(dot(uv * float2(fmod(look.time, 60.0) + 1.7, 1.3), float2(12.9898, 78.233))) * 43758.5453);
      if (look.fx > 6.5 && look.fx < 7.5) c += (grain - 0.5) * 0.08;
      if (look.fx > 10.5) c += (grain - 0.5) * 0.06;
      c = mix(plain, c, look.amount);
      c = mix(c, apply(c, look.fx), look.amount);
      c *= 1.0 - smoothstep(0.28, 0.78, distance(in.uv, float2(0.5))) * look.vignette * look.amount;
      return float4(saturate(c), 1.0);
    }
    """
}
