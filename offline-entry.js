// Bundled to vendor/transformers.bundle.js with esbuild:
//   npx esbuild offline-entry.js --bundle --format=iife --platform=browser --outfile=vendor/transformers.bundle.js
// Runtime: @huggingface/transformers 4.3.2 (Apache-2.0) + onnxruntime-web WASM in vendor/.
import { pipeline, env } from "@huggingface/transformers";
window.OfflineTF = { pipeline, env };
