import CoreImage
import Foundation
import ImageIO
import UniformTypeIdentifiers
import Vision

struct ManifestEntry: Decodable {
  let id: String
  let inputPath: String
  let outputPath: String?
}

struct ResultEntry: Encodable {
  let id: String
  let ok: Bool
  let faceCount: Int
  let humanCount: Int
  let error: String?
}

let args = Array(CommandLine.arguments.dropFirst())
let detectOnly = args.contains("--detect-only")
guard let manifestPath = args.first(where: { !$0.hasPrefix("--") }) else {
  fputs("Usage: vision-cutout [--detect-only] <manifest.json>\n", stderr)
  exit(1)
}

let manifestData = try Data(contentsOf: URL(fileURLWithPath: manifestPath))
let entries = try JSONDecoder().decode([ManifestEntry].self, from: manifestData)
let ciContext = CIContext(options: [.useSoftwareRenderer: false])
let pngType = UTType.png.identifier as CFString

func processEntry(_ entry: ManifestEntry) -> ResultEntry {
  return autoreleasepool {
    let inputUrl = URL(fileURLWithPath: entry.inputPath)
    guard let ciImage = CIImage(contentsOf: inputUrl) else {
      return ResultEntry(
        id: entry.id,
        ok: false,
        faceCount: 0,
        humanCount: 0,
        error: "Failed to load image at \(entry.inputPath)"
      )
    }

    let handler = VNImageRequestHandler(ciImage: ciImage, options: [:])
    let faceReq = VNDetectFaceRectanglesRequest()
    let humanReq = VNDetectHumanRectanglesRequest()
    humanReq.upperBodyOnly = false

    do {
      try handler.perform([faceReq, humanReq])
    } catch {
      return ResultEntry(
        id: entry.id,
        ok: false,
        faceCount: 0,
        humanCount: 0,
        error: "Detection failed: \(error.localizedDescription)"
      )
    }

    let faceCount = (faceReq.results ?? []).filter { $0.confidence >= 0.55 }.count
    let humanCount = (humanReq.results ?? []).filter { $0.confidence >= 0.55 }.count

    if detectOnly {
      return ResultEntry(
        id: entry.id,
        ok: true,
        faceCount: faceCount,
        humanCount: humanCount,
        error: nil
      )
    }

    guard let outputPath = entry.outputPath, !outputPath.isEmpty else {
      return ResultEntry(
        id: entry.id,
        ok: false,
        faceCount: faceCount,
        humanCount: humanCount,
        error: "Missing outputPath"
      )
    }

    let maskReq = VNGenerateForegroundInstanceMaskRequest()
    do {
      try handler.perform([maskReq])
      guard let obs = maskReq.results?.first else {
        return ResultEntry(
          id: entry.id,
          ok: false,
          faceCount: faceCount,
          humanCount: humanCount,
          error: "No foreground instance mask returned"
        )
      }

      let pixelBuffer = try obs.generateMaskedImage(
        ofInstances: obs.allInstances,
        from: handler,
        croppedToInstancesExtent: true
      )
      let maskedCi = CIImage(cvPixelBuffer: pixelBuffer)
      guard let cgImage = ciContext.createCGImage(maskedCi, from: maskedCi.extent) else {
        return ResultEntry(
          id: entry.id,
          ok: false,
          faceCount: faceCount,
          humanCount: humanCount,
          error: "Failed to render CGImage from masked CIImage"
        )
      }

      let outputUrl = URL(fileURLWithPath: outputPath)
      let parentDir = outputUrl.deletingLastPathComponent()
      try FileManager.default.createDirectory(at: parentDir, withIntermediateDirectories: true)

      guard let dest = CGImageDestinationCreateWithURL(outputUrl as CFURL, pngType, 1, nil) else {
        return ResultEntry(
          id: entry.id,
          ok: false,
          faceCount: faceCount,
          humanCount: humanCount,
          error: "Failed to create CGImageDestination"
        )
      }
      CGImageDestinationAddImage(dest, cgImage, nil)
      guard CGImageDestinationFinalize(dest) else {
        return ResultEntry(
          id: entry.id,
          ok: false,
          faceCount: faceCount,
          humanCount: humanCount,
          error: "Failed to finalize PNG output"
        )
      }

      return ResultEntry(
        id: entry.id,
        ok: true,
        faceCount: faceCount,
        humanCount: humanCount,
        error: nil
      )
    } catch {
      return ResultEntry(
        id: entry.id,
        ok: false,
        faceCount: faceCount,
        humanCount: humanCount,
        error: "Masking failed: \(error.localizedDescription)"
      )
    }
  }
}

let results = entries.map(processEntry)
let jsonData = try JSONEncoder().encode(results)
if let jsonString = String(data: jsonData, encoding: .utf8) {
  print(jsonString)
}
