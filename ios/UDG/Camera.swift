import AVFoundation
import CoreImage
import UIKit

/// The phone's own camera, shown behind the page. The page has the buttons, this has the picture and the recording.
/// A camera that runs inside a website has to share its time with the page, and that's what made filming stutter.
final class Camera: NSObject, @unchecked Sendable {
    struct Trouble: Error { let words: String }

    let shot = AVCaptureVideoPreviewLayer()
    let look = LookLayer()
    @MainActor private(set) lazy var view = CameraView(shot: shot, look: look)
    /// Something outside the app ended the recording, like a call.
    var onCut: (@MainActor () -> Void)?

    private let session = AVCaptureSession()
    /// Turning the camera on and changing it takes a while, so that has its own line.
    private let desk = DispatchQueue(label: "udg.camera", qos: .userInitiated)
    /// Every picture comes through here, and everything about the recording stays on it.
    private let belt = DispatchQueue(label: "udg.pictures", qos: .userInteractive)
    private let pictures = AVCaptureVideoDataOutput()
    private let sounds = AVCaptureAudioDataOutput()
    private var eye: AVCaptureDeviceInput?
    private var ear: AVCaptureDeviceInput?

    // On the belt.
    private var front = true
    private var hears = false
    private var turned = false
    /// The clock time a recording begins at. Pictures from before it are left out.
    private var begin = 0.0
    private var peeks: [CheckedContinuation<String?, Never>] = []
    private var spare: Recording?
    private var take: Recording?
    private var started: CheckedContinuation<Void, Error>?
    private var files: [String: URL] = [:]
    #if targetEnvironment(simulator)
    private var pretend: DispatchSourceTimer?
    #endif

    override init() {
        super.init()
        shot.session = session
        // Takes the page never came back for.
        let folder = FileManager.default.temporaryDirectory
        for name in (try? FileManager.default.contentsOfDirectory(atPath: folder.path())) ?? [] where name.hasPrefix("take-") {
            try? FileManager.default.removeItem(at: folder.appending(path: name))
        }
        let center = NotificationCenter.default
        center.addObserver(self, selector: #selector(interrupted), name: AVCaptureSession.wasInterruptedNotification, object: session)
        center.addObserver(self, selector: #selector(interrupted), name: UIApplication.didEnterBackgroundNotification, object: nil)
        center.addObserver(self, selector: #selector(broke), name: AVCaptureSession.runtimeErrorNotification, object: session)
    }

    // MARK: On and off

    /// Turns it on, or changes what's already on. Gives back how far it can zoom.
    func open(front: Bool, sound: Bool) async throws -> Double {
        #if targetEnvironment(simulator)
        belt.sync {
            self.front = front
            if spare == nil { spare = try? Recording(sound: false) }
        }
        play()
        return 4
        #else
        guard await AVCaptureDevice.requestAccess(for: .video) else { throw Trouble(words: "blocked") }
        if sound { guard await AVCaptureDevice.requestAccess(for: .audio) else { throw Trouble(words: "blocked") } }
        return try await withCheckedThrowingContinuation { answer in
            desk.async {
                do {
                    try self.arrange(front: front, sound: sound)
                    if !self.session.isRunning { self.session.startRunning() }
                    answer.resume(returning: min(4, Double(self.eye?.device.activeFormat.videoMaxZoomFactor ?? 1)))
                } catch { answer.resume(throwing: error) }
            }
        }
        #endif
    }

    /// Off the filming screen, but maybe coming right back. The picture stops and the mic closes. The camera stays warm.
    func rest() {
        desk.async {
            self.shot.connection?.isEnabled = false
            self.pictures.connection(with: .video)?.isEnabled = false
            if let device = self.eye?.device, device.hasTorch, device.torchMode != .off, (try? device.lockForConfiguration()) != nil {
                device.torchMode = .off
                device.unlockForConfiguration()
            }
            guard self.ear != nil else { return }
            self.session.beginConfiguration()
            self.dropSound()
            self.session.commitConfiguration()
        }
        belt.async {
            self.look.pause(true)
            #if targetEnvironment(simulator)
            self.pretend?.cancel()
            self.pretend = nil
            #endif
        }
    }

    func close() {
        desk.async {
            if self.session.isRunning { self.session.stopRunning() }
            if let eye = self.eye { self.session.removeInput(eye) }
            self.eye = nil
            self.dropSound()
        }
        belt.async {
            self.peeks.forEach { $0.resume(returning: nil) }
            self.peeks = []
            self.started?.resume(throwing: Trouble(words: "closed"))
            self.started = nil
            self.take?.toss()
            self.take = nil
            self.spare?.toss()
            self.spare = nil
            self.files.values.forEach { try? FileManager.default.removeItem(at: $0) }
            self.files = [:]
            #if targetEnvironment(simulator)
            self.pretend?.cancel()
            self.pretend = nil
            #endif
        }
    }

    private func arrange(front: Bool, sound: Bool) throws {
        session.beginConfiguration()
        defer { session.commitConfiguration() }
        session.automaticallyConfiguresApplicationAudioSession = false
        session.automaticallyConfiguresCaptureDeviceForWideColor = false
        let side: AVCaptureDevice.Position = front ? .front : .back
        if eye?.device.position != side {
            guard let device = AVCaptureDevice.default(.builtInWideAngleCamera, for: .video, position: side) else { throw Trouble(words: "no camera") }
            let next = try AVCaptureDeviceInput(device: device)
            if let eye { session.removeInput(eye) }
            eye = nil
            guard session.canAddInput(next) else { throw Trouble(words: "no camera") }
            session.addInput(next)
            eye = next
            if !session.outputs.contains(pictures) {
                pictures.videoSettings = [kCVPixelBufferPixelFormatTypeKey as String: kCVPixelFormatType_420YpCbCr8BiPlanarFullRange]
                // A late picture is worse than a missing one.
                pictures.alwaysDiscardsLateVideoFrames = true
                pictures.setSampleBufferDelegate(self, queue: belt)
                guard session.canAddOutput(pictures) else { throw Trouble(words: "no camera") }
                session.addOutput(pictures)
            }
            Camera.pace(device)
        }
        if let way = pictures.connection(with: .video) {
            way.isEnabled = true
            if way.isVideoRotationAngleSupported(90) { way.videoRotationAngle = 90 }
            // The page flips selfies itself, the same way for every kind of phone.
            way.automaticallyAdjustsVideoMirroring = false
            if way.isVideoMirroringSupported { way.isVideoMirrored = false }
        }
        if sound, ear == nil {
            guard let mic = AVCaptureDevice.default(for: .audio) else { throw Trouble(words: "no mic") }
            // The song keeps playing out loud while the mic is open.
            let audio = AVAudioSession.sharedInstance()
            try audio.setCategory(.playAndRecord, mode: .videoRecording, options: [.mixWithOthers, .defaultToSpeaker, .allowBluetoothA2DP])
            try audio.setActive(true)
            let next = try AVCaptureDeviceInput(device: mic)
            if session.canAddInput(next) {
                session.addInput(next)
                ear = next
            }
            if !session.outputs.contains(sounds), session.canAddOutput(sounds) {
                sounds.setSampleBufferDelegate(self, queue: belt)
                session.addOutput(sounds)
            }
        } else if !sound { dropSound() }
        shot.connection?.isEnabled = true
        let hears = ear != nil
        belt.async {
            self.front = front
            self.hears = hears
            self.turned = false
            self.look.pause(false)
            // Setting up a file takes a moment, so there's always one waiting for the red button.
            if self.spare?.hears != hears {
                self.spare?.toss()
                self.spare = try? Recording(sound: hears)
            }
        }
    }

    private func dropSound() {
        guard let ear else { return }
        session.removeInput(ear)
        session.removeOutput(sounds)
        self.ear = nil
        try? AVAudioSession.sharedInstance().setActive(false, options: .notifyOthersOnDeactivation)
        try? AVAudioSession.sharedInstance().setCategory(.playback)
    }

    /// 60 pictures a second on screen. In the dark it can go down to 30, never lower.
    private static func pace(_ device: AVCaptureDevice) {
        let hot = [.serious, .critical].contains(ProcessInfo.processInfo.thermalState)
        let fits = device.formats.filter { format in
            let size = CMVideoFormatDescriptionGetDimensions(format.formatDescription)
            return size.width == 1920 && size.height == 1080
                && CMFormatDescriptionGetMediaSubType(format.formatDescription) == kCVPixelFormatType_420YpCbCr8BiPlanarFullRange
        }
        // Asking for a speed the camera can't do crashes the app, so only ones that reach from 30 up count.
        func top(_ format: AVCaptureDevice.Format) -> Double {
            format.videoSupportedFrameRateRanges.filter { $0.minFrameRate <= 30 }.map(\.maxFrameRate).max() ?? 0
        }
        let quick = hot ? [] : fits.filter { top($0) >= 60 }
        let steady = fits.filter { top($0) >= 30 }
        // The widest view first, then the calmest one that's fast enough.
        guard let best = (quick.isEmpty ? steady : quick).min(by: { ($0.videoFieldOfView, top($1)) > ($1.videoFieldOfView, top($0)) }),
              (try? device.lockForConfiguration()) != nil else { return }
        device.activeFormat = best
        device.videoZoomFactor = 1
        device.activeVideoMinFrameDuration = CMTime(value: 1, timescale: quick.isEmpty ? 30 : 60)
        device.activeVideoMaxFrameDuration = CMTime(value: 1, timescale: 30)
        device.unlockForConfiguration()
    }

    // MARK: While it's on

    func zoom(to amount: Double) { change { $0.videoZoomFactor = max(1, min(CGFloat(amount), $0.activeFormat.videoMaxZoomFactor)) } }

    func light(_ on: Bool) async -> Bool {
        await withCheckedContinuation { answer in
            desk.async {
                guard let device = self.eye?.device, device.hasTorch, (try? device.lockForConfiguration()) != nil else { return answer.resume(returning: false) }
                device.torchMode = on ? .on : .off
                device.unlockForConfiguration()
                answer.resume(returning: on)
            }
        }
    }

    private func change(_ work: @escaping (AVCaptureDevice) -> Void) {
        desk.async {
            guard let device = self.eye?.device, (try? device.lockForConfiguration()) != nil else { return }
            work(device)
            device.unlockForConfiguration()
        }
    }

    func look(fx: Int, amount: Double, vignette: Double) {
        belt.async { self.look.wear(fx: fx, amount: amount, vignette: vignette) }
    }

    // MARK: Recording

    /// Starts with the first picture taken at or after `at`, which is when the page says the song starts. Answers once that's saved.
    func record(at: Double) async throws {
        try await withCheckedThrowingContinuation { (answer: CheckedContinuation<Void, Error>) in
            belt.async {
                guard self.take == nil, self.started == nil else { return answer.resume(throwing: Trouble(words: "busy")) }
                do {
                    let ready = self.spare.flatMap { $0.waits ? $0 : nil }
                    // Never more than a second off, whatever the page's clock says.
                    self.begin = min(at, Date().timeIntervalSince1970 * 1000 + 1000)
                    self.take = try ready ?? Recording(sound: self.hears)
                    self.spare = nil
                    self.started = answer
                    let mine = self.take
                    self.belt.asyncAfter(deadline: .now() + 4) {
                        // The camera isn't sending anything.
                        guard self.take === mine, let waiting = self.started else { return }
                        self.started = nil
                        self.take?.toss()
                        self.take = nil
                        waiting.resume(throwing: Trouble(words: "no picture"))
                    }
                } catch { answer.resume(throwing: error) }
            }
        }
    }

    func stop() async throws -> [String: Any] {
        let done: Recording = try await withCheckedThrowingContinuation { answer in
            belt.async {
                guard let take = self.take else { return answer.resume(throwing: Trouble(words: "nothing filmed")) }
                self.take = nil
                // Holds the last picture while the page opens the editor.
                self.look.pause(true)
                self.desk.async { self.shot.connection?.isEnabled = false }
                take.end(on: self.belt) { answer.resume(returning: take) }
                self.spare = try? Recording(sound: take.hears)
            }
        }
        guard done.good, let size = try? done.file.resourceValues(forKeys: [.fileSizeKey]).fileSize, size > 0 else {
            done.toss()
            throw Trouble(words: "couldn't save that")
        }
        let id = UUID().uuidString
        let mirrored = belt.sync { () -> Bool in
            files[id] = done.file
            return front
        }
        return ["id": id, "type": "video/mp4", "size": size, "seconds": done.seconds, "stills": done.stills.all, "last": done.stills.last ?? "", "mirror": mirrored]
    }

    /// A small picture of right now, for the filter buttons.
    func peek() async -> String? {
        await withCheckedContinuation { answer in
            belt.async { self.peeks.append(answer) }
            belt.asyncAfter(deadline: .now() + 1) {
                self.peeks.forEach { $0.resume(returning: nil) }
                self.peeks = []
            }
        }
    }

    /// The page takes the file a piece at a time. There's no way to hand it over whole.
    func read(_ id: String, from: Int, count: Int) -> String? {
        guard let file = belt.sync(execute: { files[id] }), let handle = try? FileHandle(forReadingFrom: file) else { return nil }
        defer { try? handle.close() }
        try? handle.seek(toOffset: UInt64(max(0, from)))
        return (try? handle.read(upToCount: max(1, min(count, 3_000_000))))?.base64EncodedString()
    }

    func drop(_ id: String) {
        belt.async { if let file = self.files.removeValue(forKey: id) { try? FileManager.default.removeItem(at: file) } }
    }

    @objc private func interrupted() {
        belt.async {
            // The phone kills files that are open while the app's away.
            self.spare?.toss()
            self.spare = nil
            // Finished right here, because the phone may be about to put the app to sleep. The page asks for it later.
            guard let take = self.take, self.started == nil else { return }
            take.end(on: self.belt) {}
            DispatchQueue.main.async { MainActor.assumeIsolated { self.onCut?() } }
        }
    }

    @objc private func broke() {
        interrupted()
        desk.async { if self.eye != nil, !self.session.isRunning { self.session.startRunning() } }
    }

    /// On the belt.
    private func got(picture: CMSampleBuffer) {
        guard let pixels = CMSampleBufferGetImageBuffer(picture) else { return }
        if CVPixelBufferGetWidth(pixels) > CVPixelBufferGetHeight(pixels) { return upright() }
        look.draw(pixels, mirror: front)
        if !peeks.isEmpty {
            let small = Stills.small(pixels, wide: 200)
            peeks.forEach { $0.resume(returning: small) }
            peeks = []
        }
        guard let take else { return }
        if let waiting = started {
            let clock = session.synchronizationClock ?? CMClockGetHostTimeClock()
            let age = CMTimeGetSeconds(CMTimeSubtract(CMClockGetTime(clock), CMSampleBufferGetPresentationTimeStamp(picture)))
            // Anything else means the clocks don't match, and then right now is the best guess.
            let taken = (Date().timeIntervalSince1970 - (0..<0.5 ~= age ? age : 0)) * 1000
            guard taken >= begin, take.add(picture: picture, pixels: pixels) else { return }
            started = nil
            waiting.resume()
        } else { _ = take.add(picture: picture, pixels: pixels) }
    }

    /// Some phones have the camera in there the other way around.
    private func upright() {
        guard !turned else { return }
        turned = true
        desk.async {
            guard let way = self.pictures.connection(with: .video) else { return }
            let other: CGFloat = way.videoRotationAngle == 0 ? 90 : 0
            if way.isVideoRotationAngleSupported(other) { way.videoRotationAngle = other }
        }
    }
}

extension Camera: AVCaptureVideoDataOutputSampleBufferDelegate, AVCaptureAudioDataOutputSampleBufferDelegate {
    func captureOutput(_ output: AVCaptureOutput, didOutput sample: CMSampleBuffer, from connection: AVCaptureConnection) {
        if output === pictures { got(picture: sample) } else { take?.add(sound: sample) }
    }
}

#if targetEnvironment(simulator)
extension Camera {
    /// A pretend iPhone has no camera, so this makes something to film: green, with a white bar going down.
    private func play() {
        belt.async {
            self.look.pause(false)
            guard self.pretend == nil else { return }
            self.look.always = true
            let timer = DispatchSource.makeTimerSource(queue: self.belt)
            timer.schedule(deadline: .now(), repeating: 1.0 / 60)
            timer.setEventHandler { [weak self] in
                let now = CMClockGetTime(CMClockGetHostTimeClock())
                if let sample = Camera.drawn(at: now) { self?.got(picture: sample) }
            }
            timer.resume()
            self.pretend = timer
        }
    }

    static func drawn(at now: CMTime) -> CMSampleBuffer? {
        var made: CVPixelBuffer?
        let wide = 1080, tall = 1920
        CVPixelBufferCreate(nil, wide, tall, kCVPixelFormatType_420YpCbCr8BiPlanarFullRange, [kCVPixelBufferIOSurfacePropertiesKey: [:], kCVPixelBufferMetalCompatibilityKey: true] as CFDictionary, &made)
        guard let pixels = made else { return nil }
        CVPixelBufferLockBaseAddress(pixels, [])
        let light = CVPixelBufferGetBaseAddressOfPlane(pixels, 0)!, row = CVPixelBufferGetBytesPerRowOfPlane(pixels, 0)
        memset(light, 110, row * tall)
        let top = Int(CMTimeGetSeconds(now).truncatingRemainder(dividingBy: 2) / 2 * Double(tall - 160))
        memset(light + top * row, 250, row * 160)
        // Color: less blue and less red than gray is green.
        memset(CVPixelBufferGetBaseAddressOfPlane(pixels, 1)!, 80, CVPixelBufferGetBytesPerRowOfPlane(pixels, 1) * tall / 2)
        CVPixelBufferUnlockBaseAddress(pixels, [])
        var words: CMVideoFormatDescription?
        CMVideoFormatDescriptionCreateForImageBuffer(allocator: nil, imageBuffer: pixels, formatDescriptionOut: &words)
        var timing = CMSampleTimingInfo(duration: .invalid, presentationTimeStamp: now, decodeTimeStamp: .invalid)
        var sample: CMSampleBuffer?
        guard let words else { return nil }
        CMSampleBufferCreateReadyWithImageBuffer(allocator: nil, imageBuffer: pixels, formatDescription: words, sampleTiming: &timing, sampleBufferOut: &sample)
        return sample
    }
}
#endif

/// One take, being saved. Everything here happens on the camera's belt.
final class Recording: @unchecked Sendable {
    let file: URL
    let hears: Bool
    let stills = Stills()
    private let writer: AVAssetWriter
    private let picture: AVAssetWriterInput
    private let sound: AVAssetWriterInput?
    private var first: CMTime?
    private var last = CMTime.zero
    private var over = false
    private var done = false
    private var waiting: [() -> Void] = []

    /// Set up and not used yet.
    var waits: Bool { writer.status == .writing && first == nil && !over }
    var good: Bool { writer.status == .completed }
    var seconds: Double { first.map { CMTimeGetSeconds(CMTimeSubtract(last, $0)) + 1.0 / 30 } ?? 0 }

    init(sound hears: Bool) throws {
        self.hears = hears
        file = FileManager.default.temporaryDirectory.appending(path: "take-\(UUID().uuidString).mp4")
        writer = try AVAssetWriter(outputURL: file, fileType: .mp4)
        writer.shouldOptimizeForNetworkUse = true
        picture = AVAssetWriterInput(mediaType: .video, outputSettings: [
            AVVideoCodecKey: AVVideoCodecType.h264,
            AVVideoWidthKey: 720,
            AVVideoHeightKey: 1280,
            AVVideoScalingModeKey: AVVideoScalingModeResizeAspectFill,
            AVVideoCompressionPropertiesKey: [
                AVVideoAverageBitRateKey: 7_000_000,
                AVVideoExpectedSourceFrameRateKey: 30,
                // The editor can only jump straight to a whole picture, so there are two a second.
                AVVideoMaxKeyFrameIntervalDurationKey: 0.5,
                AVVideoAllowFrameReorderingKey: false,
                AVVideoProfileLevelKey: AVVideoProfileLevelH264HighAutoLevel,
            ],
        ])
        picture.expectsMediaDataInRealTime = true
        writer.add(picture)
        if hears {
            let next = AVAssetWriterInput(mediaType: .audio, outputSettings: [
                AVFormatIDKey: kAudioFormatMPEG4AAC, AVNumberOfChannelsKey: 1, AVSampleRateKey: 44_100, AVEncoderBitRateKey: 128_000,
            ])
            next.expectsMediaDataInRealTime = true
            writer.add(next)
            sound = next
        } else { sound = nil }
        guard writer.startWriting() else { throw writer.error ?? Camera.Trouble(words: "couldn't start") }
    }

    /// True when it was saved. The screen gets 60 a second and the file gets every other one.
    func add(picture sample: CMSampleBuffer, pixels: CVPixelBuffer) -> Bool {
        guard !over, writer.status == .writing, picture.isReadyForMoreMediaData else { return false }
        let at = CMSampleBufferGetPresentationTimeStamp(sample)
        if first == nil {
            writer.startSession(atSourceTime: at)
        } else if CMTimeGetSeconds(CMTimeSubtract(at, last)) < 1.0 / 30 - 0.006 { return false }
        if first == nil { first = at }
        guard picture.append(sample) else { return false }
        last = at
        stills.maybe(pixels, at: CMTimeGetSeconds(CMTimeSubtract(at, first!)))
        return true
    }

    func add(sound sample: CMSampleBuffer) {
        guard !over, let first, let sound, sound.isReadyForMoreMediaData, CMSampleBufferGetPresentationTimeStamp(sample) >= first else { return }
        sound.append(sample)
    }

    /// Can be called twice. Both get told when it's finished.
    func end(on belt: DispatchQueue, _ then: @escaping () -> Void) {
        if done { return then() }
        waiting.append(then)
        guard !over else { return }
        over = true
        let finish = {
            belt.async {
                self.done = true
                let all = self.waiting
                self.waiting = []
                all.forEach { $0() }
            }
        }
        guard first != nil, writer.status == .writing else { return finish() }
        picture.markAsFinished()
        sound?.markAsFinished()
        writer.finishWriting { self.stills.ready(finish) }
    }

    func toss() {
        over = true
        if writer.status == .writing { writer.cancelWriting() }
        try? FileManager.default.removeItem(at: file)
    }
}

/// Small pictures along the way, for the strip in the editor.
final class Stills: @unchecked Sendable {
    private static let brush = CIContext(options: [.cacheIntermediates: false])
    private let bench = DispatchQueue(label: "udg.stills", qos: .utility)
    private var next = 0.0
    private var made: [[String: Any]] = []
    private var newest: CVPixelBuffer?
    private(set) var last: String?
    var all: [[String: Any]] { bench.sync { made } }

    func maybe(_ pixels: CVPixelBuffer, at: Double) {
        newest = pixels
        guard at >= next else { return }
        next = at + 0.8
        bench.async { if let picture = Stills.small(pixels, wide: 90) { self.made.append(["at": at, "jpeg": picture]) } }
    }

    /// The very last picture is bigger. It covers the screen while the editor opens.
    func ready(_ then: @escaping () -> Void) {
        bench.async {
            self.last = self.newest.flatMap { Stills.small($0, wide: 540) }
            self.newest = nil
            then()
        }
    }

    static func small(_ pixels: CVPixelBuffer, wide: CGFloat) -> String? {
        let image = CIImage(cvPixelBuffer: pixels)
        let size = wide / image.extent.width
        return brush.jpegRepresentation(of: image.transformed(by: CGAffineTransform(scaleX: size, y: size)), colorSpace: CGColorSpace(name: CGColorSpace.sRGB)!)?.base64EncodedString()
    }
}
