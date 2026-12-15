declare module "qrcode" {
  const QRCode: {
    toBuffer(
      text: string,
      options: { type: "png"; errorCorrectionLevel: "H"; width: number; margin: number },
    ): Promise<Buffer>;
    toString(
      text: string,
      options: { type: "svg"; errorCorrectionLevel: "H"; margin: number },
    ): Promise<string>;
  };

  export default QRCode;
}
