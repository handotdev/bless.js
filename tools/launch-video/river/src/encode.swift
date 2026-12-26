import AVFoundation
import AudioToolbox
import CoreGraphics
import CoreMedia
import CoreVideo
import Darwin
import Foundation
import VideoToolbox

struct Failure: Error, CustomStringConvertible {
  let description: String
  init(_ message: String) { description = message }
}
func check(_ condition: Bool, _ description: String) throws {
  if !condition { throw Failure(description) }
}
func checked(_ status: OSStatus, _ action: String) throws {
  if status != noErr { throw Failure("\(action): OSStatus \(status)") }
}
func log(_ string: String) { FileHandle.standardError.write(Data((string + "\n").utf8)) }
let fm = FileManager.default
let rate = 48000
let usage = """
  encode --aspect wide|tall|square --audio MIX.wav --out FILM.mp4
  encode --probe FILM.mp4

  Read tightly packed BGRA frames on stdin followed by EOF.
  Wide and tall use 2280 frames at 60 fps. Square uses 1140 frames at 30 fps.
  The stereo mix is a 38 second 48 kHz WAV. Existing outputs are never replaced.
  """
let seconds = 38

func readAll(_ address: UnsafeMutableRawPointer, _ bytes: Int, _ index: Int) throws {
  var done = 0
  while done < bytes {
    let n = Darwin.read(STDIN_FILENO, address.advanced(by: done), bytes - done)
    if n > 0 {
      done += n
      continue
    }
    if n == 0 { throw Failure("stdin EOF at raw frame \(index), byte \(done)/\(bytes)") }
    if errno != EINTR { throw Failure("stdin: " + String(cString: strerror(errno))) }
  }
}
final class RawReader {
  let w: Int, h: Int, size: Int
  let packed: UnsafeMutableRawPointer
  init(_ width: Int, _ height: Int) {
    w = width
    h = height
    size = width * height * 4
    packed = .allocate(byteCount: size, alignment: 64)
  }
  deinit { packed.deallocate() }
  func next(_ i: Int, _ pool: CVPixelBufferPool) throws -> CVPixelBuffer {
    var candidate: CVPixelBuffer?
    try checked(CVPixelBufferPoolCreatePixelBuffer(nil, pool, &candidate), "Get video pixel buffer")
    guard let pixel = candidate else { throw Failure("Missing video pixel buffer") }
    try checked(CVPixelBufferLockBaseAddress(pixel, []), "Lock video pixel buffer")
    defer { CVPixelBufferUnlockBaseAddress(pixel, []) }
    let stride = CVPixelBufferGetBytesPerRow(pixel)
    guard let dst = CVPixelBufferGetBaseAddress(pixel) else {
      throw Failure("Pixel buffer inaccessible")
    }
    if stride == 4 * w {
      try readAll(dst, size, i)
    } else {
      try readAll(packed, size, i)
      for y in 0..<h { memcpy(dst.advanced(by: y * stride), packed.advanced(by: y * w * 4), w * 4) }
    }
    CVBufferSetAttachment(
      pixel, kCVImageBufferColorPrimariesKey, kCVImageBufferColorPrimaries_ITU_R_709_2,
      .shouldPropagate)
    CVBufferSetAttachment(
      pixel, kCVImageBufferTransferFunctionKey, kCVImageBufferTransferFunction_ITU_R_709_2,
      .shouldPropagate)
    CVBufferSetAttachment(
      pixel, kCVImageBufferYCbCrMatrixKey, kCVImageBufferYCbCrMatrix_ITU_R_709_2, .shouldPropagate)
    return pixel
  }
}
final class Receiver {
  var packets: [CMSampleBuffer] = []
  let lock = NSLock()
  var problem: Failure?
  func receive(_ status: OSStatus, _ sample: CMSampleBuffer?) {
    lock.lock()
    defer { lock.unlock() }
    guard status == noErr, let buffer = sample else {
      problem = Failure("H.264 compression failed: \(status)")
      return
    }
    packets.append(buffer)
  }
}
func compress(_ w: Int, _ h: Int, _ count: Int, _ fps: Int) throws -> [CMSampleBuffer] {
  let tick = CMTime(value: 1, timescale: Int32(fps))
  let introCount = 10 * fps
  let detailRate = fps == 30 ? 13_800_000 : 29_000_000
  let typeRate = fps == 30 ? 10_500_000 : 21_300_000
  let raw = RawReader(w, h)
  let receiver = Receiver()
  let pixelSettings: [String: Any] = [
    kCVPixelBufferPixelFormatTypeKey as String: kCVPixelFormatType_32BGRA,
    kCVPixelBufferWidthKey as String: w, kCVPixelBufferHeightKey as String: h,
    kCVPixelBufferIOSurfacePropertiesKey as String: [String: Any](),
  ]
  var optional: VTCompressionSession?
  try checked(
    VTCompressionSessionCreate(
      allocator: nil, width: Int32(w), height: Int32(h),
      codecType: kCMVideoCodecType_H264, encoderSpecification: nil,
      imageBufferAttributes: pixelSettings as CFDictionary, compressedDataAllocator: nil,
      outputCallback: { ref, _, status, _, sample in
        guard let ref = ref else { return }
        Unmanaged<Receiver>.fromOpaque(ref).takeUnretainedValue().receive(status, sample)
      }, refcon: Unmanaged.passUnretained(receiver).toOpaque(), compressionSessionOut: &optional),
    "Create AVC encoder")
  guard let session = optional else { throw Failure("Missing AVC session") }
  defer {
    VTCompressionSessionInvalidate(session)
    withExtendedLifetime(receiver) {}
  }
  func set(_ key: CFString, _ value: CFTypeRef) throws {
    try checked(VTSessionSetProperty(session, key: key, value: value), "Set AVC \(key)")
  }
  try set(kVTCompressionPropertyKey_RealTime, kCFBooleanFalse)
  try set(kVTCompressionPropertyKey_ProfileLevel, kVTProfileLevel_H264_High_AutoLevel)
  try set(kVTCompressionPropertyKey_H264EntropyMode, kVTH264EntropyMode_CABAC)
  try set(kVTCompressionPropertyKey_AllowFrameReordering, kCFBooleanTrue)
  try set(kVTCompressionPropertyKey_AverageBitRate, NSNumber(value: detailRate))
  try set(kVTCompressionPropertyKey_ExpectedFrameRate, NSNumber(value: fps))
  try set(kVTCompressionPropertyKey_MaxKeyFrameInterval, NSNumber(value: fps))
  try set(kVTCompressionPropertyKey_ColorPrimaries, kCVImageBufferColorPrimaries_ITU_R_709_2)
  try set(kVTCompressionPropertyKey_TransferFunction, kCVImageBufferTransferFunction_ITU_R_709_2)
  try set(kVTCompressionPropertyKey_YCbCrMatrix, kCVImageBufferYCbCrMatrix_ITU_R_709_2)
  try checked(VTCompressionSessionPrepareToEncodeFrames(session), "Prepare AVC")
  guard let pool = VTCompressionSessionGetPixelBufferPool(session) else {
    throw Failure("Missing encoder buffer pool")
  }
  for i in 0..<count {
    try autoreleasepool {
      // Preserve the bright edges of the moving metal and the microgrooves.
      if i == introCount {
        try set(kVTCompressionPropertyKey_AverageBitRate, NSNumber(value: typeRate))
      }
      if i == count - 2 * fps {
        try set(kVTCompressionPropertyKey_AverageBitRate, NSNumber(value: detailRate))
      }
      let pixel = try raw.next(i, pool)
      try checked(
        VTCompressionSessionEncodeFrame(
          session, imageBuffer: pixel,
          presentationTimeStamp: CMTime(value: Int64(i), timescale: Int32(fps)), duration: tick, frameProperties: nil,
          sourceFrameRefcon: nil, infoFlagsOut: nil), "Encode frame \(i)")
    }
    if (i + 1) % 120 == 0 || i + 1 == count { log("Encoded \(i+1)/\(count) stdin frames") }
  }
  try checked(
    VTCompressionSessionCompleteFrames(session, untilPresentationTimeStamp: .invalid), "Flush AVC")
  if let issue = receiver.problem { throw issue }
  try check(receiver.packets.count == count, "Encoder dropped frames")
  return receiver.packets
}
final class Sound {
  let file: AVAudioFile
  let input: AVAssetWriterInput
  let channels: Int
  let bytesPerFrame: Int
  let desc: CMAudioFormatDescription
  let buffer: AVAudioPCMBuffer
  let total: Int
  var pos = 0
  init(_ url: URL, total: Int) throws {
    let reader = try AVAudioFile(
      forReading: url, commonFormat: .pcmFormatFloat32, interleaved: true)
    let format = reader.processingFormat
    let n = Int(format.channelCount)
    try check(
      format.sampleRate == Double(rate) && (n == 1 || n == 2),
      "Expected mono or stereo WAV at 48 kHz")
    try check(reader.length == total && n == 2, "Expected exactly 38 seconds of stereo audio")
    guard let temp = AVAudioPCMBuffer(pcmFormat: format, frameCapacity: 4096) else {
      throw Failure("Cannot create audio read buffer")
    }
    let settings: [String: Any] = [
      AVFormatIDKey: kAudioFormatMPEG4AAC, AVSampleRateKey: rate, AVNumberOfChannelsKey: n,
      AVEncoderBitRateKey: n == 1 ? 160000 : 320000,
      AVEncoderAudioQualityKey: AVAudioQuality.max.rawValue,
    ]
    let audioIn = AVAssetWriterInput(
      mediaType: .audio, outputSettings: settings, sourceFormatHint: format.formatDescription)
    audioIn.expectsMediaDataInRealTime = false
    self.channels = n
    self.file = reader
    self.input = audioIn
    self.bytesPerFrame = n * MemoryLayout<Float>.stride
    self.desc = format.formatDescription
    self.buffer = temp
    self.total = total
    log("Audio: \(n) ch, 48000 Hz, \(reader.length) frames, using \(total) frames")
  }
  func next() throws -> CMSampleBuffer {
    let n = min(Int(buffer.frameCapacity), total - pos)
    let bytes = n * bytesPerFrame
    buffer.frameLength = AVAudioFrameCount(n)
    guard let dst = buffer.mutableAudioBufferList.pointee.mBuffers.mData else {
      throw Failure("Cannot access PCM")
    }
    memset(dst, 0, bytes)
    if file.framePosition < file.length {
      let ask = min(n, Int(file.length - file.framePosition))
      try file.read(into: buffer, frameCount: AVAudioFrameCount(ask))
      try check(buffer.frameLength == ask, "Unexpected end of WAV")
    }
    var storage: CMBlockBuffer?
    try checked(
      CMBlockBufferCreateWithMemoryBlock(
        allocator: kCFAllocatorDefault, memoryBlock: nil, blockLength: bytes,
        blockAllocator: kCFAllocatorDefault, customBlockSource: nil, offsetToData: 0,
        dataLength: bytes, flags: 0, blockBufferOut: &storage), "Create audio storage")
    try checked(
      CMBlockBufferReplaceDataBytes(
        with: dst, blockBuffer: storage!, offsetIntoDestination: 0, dataLength: bytes), "Copy PCM")
    var timing = CMSampleTimingInfo(
      duration: CMTime(value: 1, timescale: Int32(rate)),
      presentationTimeStamp: CMTime(value: Int64(pos), timescale: Int32(rate)),
      decodeTimeStamp: .invalid)
    var unit = bytesPerFrame
    var sample: CMSampleBuffer?
    try checked(
      CMSampleBufferCreateReady(
        allocator: kCFAllocatorDefault, dataBuffer: storage!,
        formatDescription: desc, sampleCount: n, sampleTimingEntryCount: 1,
        sampleTimingArray: &timing,
        sampleSizeEntryCount: 1, sampleSizeArray: &unit, sampleBufferOut: &sample),
      "Build audio packet")
    pos += n
    return sample!
  }
}

func encode(_ args: [String]) throws {
  let started = Date()
  var params: [String: String] = [:]
  try check(args.count % 2 == 0, usage)
  for i in stride(from: 0, to: args.count, by: 2) {
    try check(["--aspect", "--out", "--audio"].contains(args[i]), "Unknown option \(args[i])")
    params[args[i]] = args[i + 1]
  }
  guard let aspect = params["--aspect"], ["wide", "tall", "square"].contains(aspect),
    let output = params["--out"], let mix = params["--audio"]
  else { throw Failure(usage) }
  let dest = URL(fileURLWithPath: output)
  try check(!fm.fileExists(atPath: dest.path), "Output exists: " + dest.path)
  let fps = aspect == "square" ? 30 : 60
  let count = seconds * fps
  let duration = CMTime(value: Int64(count), timescale: Int32(fps))
  let audio = try Sound(URL(fileURLWithPath: mix), total: count * (rate / fps))
  let w = aspect == "wide" ? 1920 : 1080
  let h = aspect == "tall" ? 1920 : 1080
  let packets = try compress(w, h, count, fps)
  guard let format = CMSampleBufferGetFormatDescription(packets[0]) else {
    throw Failure("Missing encoded video format")
  }
  let pts = packets.map {
    Int(
      CMTimeConvertScale($0.presentationTimeStamp, timescale: Int32(fps), method: .roundHalfAwayFromZero)
        .value)
  }
  try check(pts.sorted() == Array(0..<count), "Non-contiguous picture timestamps")
  // The writer stages a second copy for fast-start. Keep its intermediates together.
  let scratch = dest.deletingLastPathComponent().appendingPathComponent(
    ".vessel-\(UUID().uuidString)", isDirectory: true)
  try fm.createDirectory(at: scratch, withIntermediateDirectories: false)
  defer { try? fm.removeItem(at: scratch) }
  let temp = scratch.appendingPathComponent("render.mp4")
  let writer = try AVAssetWriter(outputURL: temp, fileType: .mp4)
  writer.shouldOptimizeForNetworkUse = true
  writer.movieTimeScale = Int32(rate)
  let video = AVAssetWriterInput(mediaType: .video, outputSettings: nil, sourceFormatHint: format)
  video.expectsMediaDataInRealTime = false
  video.mediaTimeScale = 60000
  try check(writer.canAdd(video), "This system cannot add the AVC input")
  writer.add(video)
  do {
    let sound = audio
    try check(writer.canAdd(sound.input), "This system cannot add AAC")
    writer.add(sound.input)
  }
  func failure(_ note: String) -> Failure {
    Failure(note + " / " + String(describing: writer.error))
  }
  guard writer.startWriting() else { throw failure("Could not start writer") }
  writer.startSession(atSourceTime: .zero)
  log("Muxing \(count) frames of \(w)×\(h), \(fps) fps, H.264 high, Rec. 709")
  var lastProgress = Date()
  var frame = 0
  do {
    while frame < count || audio.pos < audio.total {
      guard writer.status == .writing else { throw failure("Encoding failed") }
      var progressed = false
      if frame < count && video.isReadyForMoreMediaData {
        guard video.append(packets[frame]) else { throw failure("Failed at video packet \(frame)") }
        frame += 1
        if frame == count { video.markAsFinished() }
        if frame % (fps * 5) == 0 || frame == count { log("Muxed \(frame)/\(count)") }
        progressed = true
      }
      if audio.pos < audio.total, audio.input.isReadyForMoreMediaData,
        frame == count || audio.pos <= frame * rate / fps + rate / 2
          || !video.isReadyForMoreMediaData
      {
        let sound = audio
        try autoreleasepool {
          let packet = try sound.next()
          guard sound.input.append(packet) else {
            throw failure("Audio failed at sample \(sound.pos)")
          }
        }
        if sound.pos == sound.total { sound.input.markAsFinished() }
        progressed = true
      }
      if progressed {
        lastProgress = Date()
      } else {
        if Date().timeIntervalSince(lastProgress) > 30 { throw failure("Writer stalled") }
        usleep(1000)
      }
    }
    writer.endSession(atSourceTime: duration)
    let complete = DispatchSemaphore(value: 0)
    writer.finishWriting { complete.signal() }
    guard complete.wait(timeout: .now() + 120) == .success && writer.status == .completed else {
      throw failure("Finalization failed")
    }
  } catch {
    if writer.status == .writing { writer.cancelWriting() }
    throw error
  }
  let checkAsset = AVURLAsset(url: temp)
  guard let vt = checkAsset.tracks(withMediaType: .video).first,
    abs(vt.timeRange.duration.seconds - duration.seconds) < 0.0001,
    Int(vt.naturalSize.width) == w, Int(vt.naturalSize.height) == h
  else { throw Failure("Export failed video duration/size check") }
  do {
    guard let at = checkAsset.tracks(withMediaType: .audio).first,
      abs(at.timeRange.duration.seconds - duration.seconds) < 0.001
    else {
      throw Failure("Export failed audio duration check")
    }
  }
  try fm.moveItem(at: temp, to: dest)
  log("Wall time \(String(format:"%.2f",Date().timeIntervalSince(started))) s")
  print(dest.path)
}
func probe(_ url: URL) throws {
  let asset = AVURLAsset(url: url)
  guard let video = asset.tracks(withMediaType: .video).first else { throw Failure("No video") }
  print(
    "duration \(asset.duration.seconds) s, \(video.naturalSize.width) x \(video.naturalSize.height), \(video.nominalFrameRate) fps, \(video.estimatedDataRate/1e6) Mbps"
  )
  if let desc = video.formatDescriptions.first {
    let info = CMFormatDescriptionGetExtensions(desc as! CMFormatDescription)! as NSDictionary
    print(
      "color:", info[kCMFormatDescriptionExtension_ColorPrimaries] ?? "?",
      info[kCMFormatDescriptionExtension_TransferFunction] ?? "?",
      info[kCMFormatDescriptionExtension_YCbCrMatrix] ?? "?")
  }
  let vr = try AVAssetReader(asset: asset)
  let vo = AVAssetReaderTrackOutput(
    track: video,
    outputSettings: [kCVPixelBufferPixelFormatTypeKey as String: kCVPixelFormatType_32BGRA])
  vr.add(vo)
  guard vr.startReading() else { throw Failure("Cannot inspect compressed video") }
  var stamps: [Double] = []

  while let b = vo.copyNextSampleBuffer() {
    if CMSampleBufferGetImageBuffer(b) != nil {
      stamps.append(CMSampleBufferGetPresentationTimeStamp(b).seconds)
    }
  }
  try check(vr.status == .completed, "Video packet scan failed")
  let fps = video.naturalSize.width == video.naturalSize.height ? 30 : 60
  let frameCount = seconds * fps
  let error =
    stamps.enumerated().map { abs($0.element - Double($0.offset) / Double(fps)) }.max() ?? 1
  try check(stamps.count == frameCount && error < 0.00001, "Invalid frame count or timing")
  print("Verified", stamps.count, "frames")
  if let audio = asset.tracks(withMediaType: .audio).first {
    let ar = try AVAssetReader(asset: asset)
    let ao = AVAssetReaderTrackOutput(
      track: audio,
      outputSettings: [
        AVFormatIDKey: kAudioFormatLinearPCM, AVLinearPCMIsFloatKey: true,
        AVLinearPCMBitDepthKey: 32, AVLinearPCMIsBigEndianKey: false,
        AVLinearPCMIsNonInterleaved: false,
      ])
    ar.add(ao)
    guard ar.startReading() else { throw Failure("Cannot decode audio") }
    var n = 0
    var ch = 0
    var peak: Float = 0
    var first = 0.0
    var last = 0.0
    while let b = ao.copyNextSampleBuffer() {
      let count = CMSampleBufferGetNumSamples(b)
      let time = CMSampleBufferGetPresentationTimeStamp(b).seconds
      guard let buf = CMSampleBufferGetDataBuffer(b) else { throw Failure("Missing audio packet") }
      let bytes = CMBlockBufferGetDataLength(buf)
      var data = [Float](repeating: 0, count: bytes / 4)
      try checked(
        data.withUnsafeMutableBytes { p in
          CMBlockBufferCopyDataBytes(
            buf, atOffset: 0, dataLength: bytes, destination: p.baseAddress!)
        }, "Read PCM")
      ch = data.count / count
      if n == 0 { first = time }
      for v in data {
        peak = max(peak, abs(v))
      }
      n += count
      last = time + Double(count) / 48000
    }
    try check(ar.status == .completed, "Audio decode failed: " + String(describing: ar.error))
    try check(
      n == 38 * rate && abs(first) < 0.00001 && abs(last - 38) < 0.00001 && ch == 2 && peak > 0
        && peak < 1, "Invalid soundtrack")
    print("Verified 38 s stereo mix. Peak", peak)
  } else {
    throw Failure("Missing audio")
  }
}
do {
  let args = Array(CommandLine.arguments.dropFirst())
  if args.first == "--probe" && args.count == 2 {
    try probe(URL(fileURLWithPath: args[1]))
  } else if args.first == "--help" {
    print(usage)
  } else {
    try encode(args)
  }
} catch {
  log("Error: " + String(describing: error))
  exit(1)
}
