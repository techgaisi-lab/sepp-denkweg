# Sepps Denkweg

Eine Mindmap im Browser. Du tippst oder sprichst einen Satz und siehst Schritt für Schritt, wie die Sprach-App Sepp ihn verarbeitet und warum sie sich so entscheidet.

Website: https://techgaisi-lab.github.io/sepp-denkweg/

Alles läuft im Browser. Ton und Text verlassen das Gerät nicht. Beim ersten Einsprechen lädt die Seite das Sprachmodell (46 MB). Das Satzmodell (198 MB) lädt nur auf Knopfdruck, danach bleibt es im Browser gespeichert.

Der Inhalt dieses Repos wird aus dem Quellcode von Sepp gebaut und bei jeder neuen Version ersetzt. Änderungen von Hand gehen dabei verloren.

## Fremde Bestandteile

- [Vosk](https://alphacephei.com/vosk/) und das Modell vosk-model-small-de-0.15 von Alpha Cephei, Apache 2.0. Im Modell sind die Endpointer-Werte in `conf/model.conf` an Sepp angepasst.
- [vosk-browser](https://github.com/ccoreilly/vosk-browser) 0.0.8, Apache 2.0. Übernommen ist nur der WASM-Teil. Lizenztext: `vosk/LICENSE`.
- Ortsnamen von Statistik Austria über [oe_gemeinden](https://github.com/bresu/oe_gemeinden), CC BY-SA 4.0.
- [EmbeddingGemma 2](https://huggingface.co/onnx-community/embeddinggemma-2-ONNX) von Google, Apache 2.0. Die Dateien in `satz/` sind umgebaut: Die Gewichte liegen in Teilen, der Wortschatz und die Vektoren der Beispielsätze sind vorberechnet.
- [ONNX Runtime Web](https://github.com/microsoft/onnxruntime) von Microsoft, MIT (`satz/ort.js`, `satz/ort.wasm`).
