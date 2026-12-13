declare module "qrcode" {
  const QRCode: {
    toBuffer(
      text: string,
      options: { type: "png"; errorCorrectionLevel: "H"; width: number; margin: number },
    ): Promise<Buffer>;
  };

  export default QRCode;
}
