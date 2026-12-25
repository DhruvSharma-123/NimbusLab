# Model provenance

The unmodified quantized ONNX model and vocabulary in this directory are from [Xenova/all-MiniLM-L6-v2](https://huggingface.co/Xenova/all-MiniLM-L6-v2/tree/main) on Hugging Face. The base encoder is [sentence-transformers/all-MiniLM-L6-v2](https://huggingface.co/sentence-transformers/all-MiniLM-L6-v2). The upstream model card is included as README.md. See [Apache License 2.0](LICENSE.txt).

| Upstream file | Bundled file |
| --- | --- |
| onnx/model_quantized.onnx | model_quantized.onnx |
| vocab.txt | vocab.txt |

NimbusLab adds the English tokenizer, mean pooling, template selection and resource sizing in server/sizing.js. It does not train or fine-tune the model.
