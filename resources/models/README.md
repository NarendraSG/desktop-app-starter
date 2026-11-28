# Offline models

Used by the Passport Photo screen. They run locally through onnxruntime-node; nothing is sent over the network.

| File | Purpose | Source | Licence |
| --- | --- | --- | --- |
| `face-detector.onnx` | Face detection (UltraFace RFB-640) | https://github.com/Linzaer/Ultra-Light-Fast-Generic-Face-Detector-1MB (`models/onnx/version-RFB-640.onnx`) | MIT |
| `portrait-matting.onnx` | Background removal (MODNet portrait matting) | https://huggingface.co/Xenova/modnet (`onnx/model.onnx`), from https://github.com/ZHKKKe/MODNet | Apache-2.0 |

Confirm the licence texts in the upstream repositories before redistributing the app.
