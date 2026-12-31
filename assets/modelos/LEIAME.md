Modelos de inteligência artificial.

Pra melhorar foto: os dois são do Real-ESRGAN (BSD-3-Clause), https://github.com/xinntao/Real-ESRGAN,
convertidos pra ONNX com os pesos em 16 bits. Entrada `x` [1, 3, h, w], de 0 a 1;
saída `y` 4 vezes maior.

- `foto-leve.onnx`: realesr-general-x4v3 misturado com o realesr-general-wdn-x4v3
  (60% e 40%), que limpa menos e guarda mais textura.
- `foto-forte.onnx`: RealESRGAN_x4plus. Só é baixado na qualidade Máxima.

Pra tirar o fundo:

- `recorte.onnx`: u2netp, do U-2-Net (Apache-2.0), https://github.com/xuebinqin/U-2-Net,
  no arquivo publicado pelo rembg (https://github.com/danielgatis/rembg).
