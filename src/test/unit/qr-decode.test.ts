import { expect } from "chai";
import {
  computeQrCropRegion,
  dataUrlToBlob,
  decodeQrFromRgba,
} from "../../models/qr-decode";

describe("qr-decode helpers", () => {
  it("scales CSS crop coordinates to 1x and 2x HiDPI bitmap dimensions", () => {
    const rect = { left: 100, top: 50, width: 200, height: 150 };
    expect(computeQrCropRegion(rect, 1000, 800, 1000, 800)).to.deep.equal({
      x: 100,
      y: 50,
      width: 200,
      height: 150,
    });
    expect(computeQrCropRegion(rect, 2000, 1600, 1000, 800)).to.deep.equal({
      x: 200,
      y: 100,
      width: 400,
      height: 300,
    });
  });

  it("clamps selections that extend outside viewport bounds", () => {
    const rect = { left: -20, top: -10, width: 120, height: 110 };
    expect(computeQrCropRegion(rect, 500, 400, 500, 400)).to.deep.equal({
      x: 0,
      y: 0,
      width: 100,
      height: 100,
    });

    const bottomRight = { left: 450, top: 360, width: 200, height: 200 };
    expect(computeQrCropRegion(bottomRight, 500, 400, 500, 400)).to.deep.equal({
      x: 450,
      y: 360,
      width: 50,
      height: 40,
    });
  });

  it("returns null for zero-size, off-screen, or invalid inputs", () => {
    expect(
      computeQrCropRegion(
        { left: 10, top: 10, width: 0, height: 50 },
        500,
        400,
        500,
        400
      )
    ).to.equal(null);
    expect(
      computeQrCropRegion(
        { left: 600, top: 10, width: 50, height: 50 },
        500,
        400,
        500,
        400
      )
    ).to.equal(null);
    expect(
      computeQrCropRegion(
        { left: NaN, top: 0, width: 50, height: 50 },
        500,
        400,
        500,
        400
      )
    ).to.equal(null);
    expect(
      computeQrCropRegion(
        { left: 0, top: 0, width: 50, height: 50 },
        500,
        400,
        0,
        400
      )
    ).to.equal(null);
  });

  it("returns null cleanly on blank RGBA buffers", () => {
    const blank = new Uint8ClampedArray(64 * 64 * 4).fill(255);
    expect(decodeQrFromRgba(blank, 64, 64)).to.equal(null);
    expect(decodeQrFromRgba(new Uint8ClampedArray(0), 0, 0)).to.equal(null);
  });

  it("converts base64 data URLs to Blob without fetch()", async () => {
    const blob = dataUrlToBlob("data:image/png;base64,iVBORw0KGgo=");
    expect(blob.type).to.equal("image/png");
    expect(blob.size).to.equal(8);
  });
});
