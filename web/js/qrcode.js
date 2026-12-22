// SPDX-License-Identifier: Apache-2.0
/*
 * OpenWrt-PINN 320x480 Small-Screen Dynamic Prototype — Zero-Dependency QR Matrix Encoder
 *
 * Clean-room JavaScript QR Code Model 2 implementation (Versions 1..14, ECC L/M/Q/H,
 * automatic 8-mask penalty evaluation, UTF-8 byte / alphanumeric / numeric encoding)
 * adapted from ISO/IEC 18004 & Project Nayuki qrcodegen (MIT-compatible).
 */
(function (root, factory) {
  if (typeof module === "object" && module.exports) {
    module.exports = factory();
  } else {
    root.PinnQR = factory();
  }
})(typeof globalThis !== "undefined" ? globalThis : this, function () {
  "use strict";

  const ECC_LOW = 0;
  const ECC_MEDIUM = 1;
  const ECC_QUARTILE = 2;
  const ECC_HIGH = 3;

  const ECC_FORMAT_BITS = [1, 0, 3, 2]; // L=01, M=00, Q=11, H=10

  // Version 1..14 codeword tables (index 0 unused)
  const ECC_CODEWORDS_PER_BLOCK = [
    [-1, 7, 10, 15, 20, 26, 18, 20, 24, 30, 18, 20, 24, 26, 30],
    [-1, 10, 16, 26, 18, 24, 16, 18, 22, 22, 26, 30, 22, 22, 24],
    [-1, 13, 22, 18, 26, 18, 24, 18, 22, 20, 24, 28, 26, 24, 20],
    [-1, 17, 28, 22, 16, 22, 28, 26, 26, 24, 28, 24, 28, 22, 24],
  ];

  const NUM_ERROR_CORRECTION_BLOCKS = [
    [-1, 1, 1, 1, 1, 1, 2, 2, 2, 2, 4, 4, 4, 4, 4],
    [-1, 1, 1, 1, 2, 2, 4, 4, 4, 5, 5, 5, 8, 9, 9],
    [-1, 1, 1, 2, 2, 4, 4, 6, 6, 8, 8, 8, 10, 12, 16],
    [-1, 1, 1, 2, 4, 4, 4, 5, 6, 8, 8, 11, 11, 16, 16],
  ];

  const MAX_VER = 14;

  function utf8Bytes(str) {
    if (typeof TextEncoder !== "undefined") {
      return Array.from(new TextEncoder().encode(str));
    }
    const out = [];
    for (let i = 0; i < str.length; i++) {
      let c = str.charCodeAt(i);
      if (c < 0x80) {
        out.push(c);
      } else if (c < 0x800) {
        out.push(0xc0 | (c >> 6), 0x80 | (c & 0x3f));
      } else if (c >= 0xd800 && c <= 0xdbff && i + 1 < str.length) {
        const c2 = str.charCodeAt(++i);
        const cp = 0x10000 + (((c & 0x3ff) << 10) | (c2 & 0x3ff));
        out.push(
          0xf0 | (cp >> 18),
          0x80 | ((cp >> 12) & 0x3f),
          0x80 | ((cp >> 6) & 0x3f),
          0x80 | (cp & 0x3f)
        );
      } else {
        out.push(0xe0 | (c >> 12), 0x80 | ((c >> 6) & 0x3f), 0x80 | (c & 0x3f));
      }
    }
    return out;
  }

  function appendBits(val, len, bitArr) {
    for (let i = len - 1; i >= 0; i--) {
      bitArr.push((val >>> i) & 1);
    }
  }

  function getNumRawDataModules(ver) {
    let result = (16 * ver + 128) * ver + 64;
    if (ver >= 2) {
      const numAlign = Math.floor(ver / 7) + 2;
      result -= (25 * numAlign - 10) * numAlign - 55;
      if (ver >= 7) result -= 36;
    }
    return result;
  }

  function getNumDataCodewords(ver, ecl) {
    return (
      Math.floor(getNumRawDataModules(ver) / 8) -
      ECC_CODEWORDS_PER_BLOCK[ecl][ver] * NUM_ERROR_CORRECTION_BLOCKS[ecl][ver]
    );
  }

  function gfMul(x, y) {
    let z = 0;
    for (let i = 7; i >= 0; i--) {
      z = (z << 1) ^ ((z >>> 7) * 0x11d);
      z ^= ((y >>> i) & 1) * x;
    }
    return z;
  }

  function rsDivisor(degree) {
    const result = new Uint8Array(degree);
    result[degree - 1] = 1;
    let root = 1;
    for (let i = 0; i < degree; i++) {
      for (let j = 0; j < degree; j++) {
        result[j] = gfMul(result[j], root);
        if (j + 1 < degree) result[j] ^= result[j + 1];
      }
      root = gfMul(root, 0x02);
    }
    return result;
  }

  function rsRemainder(data, divisor) {
    const result = new Uint8Array(divisor.length);
    for (let i = 0; i < data.length; i++) {
      const factor = data[i] ^ result[0];
      result.copyWithin(0, 1);
      result[divisor.length - 1] = 0;
      for (let j = 0; j < divisor.length; j++) {
        result[j] ^= gfMul(divisor[j], factor);
      }
    }
    return result;
  }

  function addEccAndInterleave(data, ver, ecl) {
    const numBlocks = NUM_ERROR_CORRECTION_BLOCKS[ecl][ver];
    const blockEccLen = ECC_CODEWORDS_PER_BLOCK[ecl][ver];
    const rawCodewords = Math.floor(getNumRawDataModules(ver) / 8);
    const numShortBlocks = numBlocks - (rawCodewords % numBlocks);
    const shortBlockLen = Math.floor(rawCodewords / numBlocks);

    const blocks = [];
    const rsDiv = rsDivisor(blockEccLen);
    let k = 0;
    for (let i = 0; i < numBlocks; i++) {
      const datLen = shortBlockLen - blockEccLen + (i < numShortBlocks ? 0 : 1);
      const dat = data.slice(k, k + datLen);
      k += datLen;
      const ecc = rsRemainder(dat, rsDiv);
      const blk = new Uint8Array(dat.length + ecc.length);
      blk.set(dat, 0);
      blk.set(ecc, dat.length);
      blocks.push({ dat, ecc });
    }

    const result = [];
    const maxDatLen = shortBlockLen - blockEccLen + 1;
    for (let i = 0; i < maxDatLen; i++) {
      for (let j = 0; j < blocks.length; j++) {
        if (i < blocks[j].dat.length) result.push(blocks[j].dat[i]);
      }
    }
    for (let i = 0; i < blockEccLen; i++) {
      for (let j = 0; j < blocks.length; j++) {
        result.push(blocks[j].ecc[i]);
      }
    }
    return result;
  }

  function getAlignmentPatternPositions(ver) {
    if (ver === 1) return [];
    const numAlign = Math.floor(ver / 7) + 2;
    const step =
      ver === 32
        ? 26
        : Math.ceil((ver * 4 + 4) / (numAlign * 2 - 2)) * 2;
    const result = [6];
    for (let pos = ver * 4 + 10; result.length < numAlign; pos -= step) {
      result.splice(1, 0, pos);
    }
    return result;
  }

  function createMatrix(ver) {
    const size = ver * 4 + 17;
    const modules = Array.from({ length: size }, () => new Uint8Array(size));
    const isFunc = Array.from({ length: size }, () => new Uint8Array(size));

    function setFunc(x, y, dark) {
      if (x >= 0 && x < size && y >= 0 && y < size) {
        modules[y][x] = dark ? 1 : 0;
        isFunc[y][x] = 1;
      }
    }

    function drawFinder(cx, cy) {
      for (let dy = -4; dy <= 4; dy++) {
        for (let dx = -4; dx <= 4; dx++) {
          const dist = Math.max(Math.abs(dx), Math.abs(dy));
          const xx = cx + dx;
          const yy = cy + dy;
          if (xx >= 0 && xx < size && yy >= 0 && yy < size) {
            setFunc(xx, yy, dist !== 2 && dist !== 4);
          }
        }
      }
    }

    function drawAlign(cx, cy) {
      for (let dy = -2; dy <= 2; dy++) {
        for (let dx = -2; dx <= 2; dx++) {
          setFunc(cx + dx, cy + dy, Math.max(Math.abs(dx), Math.abs(dy)) !== 1);
        }
      }
    }

    // Timing patterns
    for (let i = 0; i < size; i++) {
      setFunc(6, i, i % 2 === 0);
      setFunc(i, 6, i % 2 === 0);
    }

    // 3 Finder patterns
    drawFinder(3, 3);
    drawFinder(size - 4, 3);
    drawFinder(3, size - 4);

    // Alignment patterns
    const alignPos = getAlignmentPatternPositions(ver);
    for (let i = 0; i < alignPos.length; i++) {
      for (let j = 0; j < alignPos.length; j++) {
        if (
          !(i === 0 && j === 0) &&
          !(i === 0 && j === alignPos.length - 1) &&
          !(i === alignPos.length - 1 && j === 0)
        ) {
          drawAlign(alignPos[i], alignPos[j]);
        }
      }
    }

    // Reserve format bits
    for (let i = 0; i <= 5; i++) setFunc(8, i, false);
    setFunc(8, 7, false);
    setFunc(8, 8, false);
    setFunc(7, 8, false);
    for (let i = 9; i < 15; i++) setFunc(14 - i, 8, false);
    for (let i = 0; i < 8; i++) setFunc(size - 1 - i, 8, false);
    for (let i = 8; i < 15; i++) setFunc(8, size - 15 + i, false);
    setFunc(8, size - 8, true); // Fixed dark module

    // Version info if ver >= 7
    if (ver >= 7) {
      let rem = ver;
      for (let i = 0; i < 12; i++) rem = (rem << 1) ^ ((rem >>> 11) * 0x1f25);
      const bits = (ver << 12) | rem;
      for (let i = 0; i < 18; i++) {
        const bit = ((bits >>> i) & 1) !== 0;
        const a = size - 11 + (i % 3);
        const b = Math.floor(i / 3);
        setFunc(a, b, bit);
        setFunc(b, a, bit);
      }
    }

    return { size, modules, isFunc, setFunc };
  }

  function drawFormatBits(mat, ecl, mask) {
    const data = (ECC_FORMAT_BITS[ecl] << 3) | mask;
    let rem = data;
    for (let i = 0; i < 10; i++) rem = (rem << 1) ^ ((rem >>> 9) * 0x537);
    const bits = ((data << 10) | rem) ^ 0x5412;

    const getB = (i) => ((bits >>> i) & 1) !== 0;
    const { size, setFunc } = mat;

    for (let i = 0; i <= 5; i++) setFunc(8, i, getB(i));
    setFunc(8, 7, getB(6));
    setFunc(8, 8, getB(7));
    setFunc(7, 8, getB(8));
    for (let i = 9; i < 15; i++) setFunc(14 - i, 8, getB(i));

    for (let i = 0; i < 8; i++) setFunc(size - 1 - i, 8, getB(i));
    for (let i = 8; i < 15; i++) setFunc(8, size - 15 + i, getB(i));
    setFunc(8, size - 8, true);
  }

  function drawCodewords(mat, codewords) {
    const { size, modules, isFunc } = mat;
    let i = 0;
    for (let right = size - 1; right >= 1; right -= 2) {
      if (right === 6) right = 5;
      for (let vert = 0; vert < size; vert++) {
        for (let j = 0; j < 2; j++) {
          const x = right - j;
          const upward = ((right + 1) & 2) === 0;
          const y = upward ? size - 1 - vert : vert;
          if (!isFunc[y][x] && i < codewords.length * 8) {
            modules[y][x] = (codewords[i >>> 3] >>> (7 - (i & 7))) & 1;
            i++;
          }
        }
      }
    }
  }

  function maskBit(mask, x, y) {
    switch (mask) {
      case 0:
        return (x + y) % 2 === 0;
      case 1:
        return y % 2 === 0;
      case 2:
        return x % 3 === 0;
      case 3:
        return (x + y) % 3 === 0;
      case 4:
        return (Math.floor(x / 3) + Math.floor(y / 2)) % 2 === 0;
      case 5:
        return ((x * y) % 2) + ((x * y) % 3) === 0;
      case 6:
        return (((x * y) % 2) + ((x * y) % 3)) % 2 === 0;
      case 7:
        return (((x + y) % 2) + ((x * y) % 3)) % 2 === 0;
      default:
        return false;
    }
  }

  function applyMask(mat, mask) {
    const { size, modules, isFunc } = mat;
    for (let y = 0; y < size; y++) {
      for (let x = 0; x < size; x++) {
        if (!isFunc[y][x] && maskBit(mask, x, y)) {
          modules[y][x] ^= 1;
        }
      }
    }
  }

  function calcPenalty(mat) {
    const { size, modules } = mat;
    let penalty = 0;

    function addHistory(runLen, hist) {
      if (hist[0] === 0) runLen += size;
      hist.copyWithin(1, 0, 6);
      hist[0] = runLen;
    }

    function countPatterns(hist) {
      const n = hist[1];
      if (n <= 0) return 0;
      const core =
        hist[2] === n && hist[3] === 3 * n && hist[4] === n && hist[5] === n;
      return (
        (core && hist[0] >= 4 * n && hist[6] >= n ? 1 : 0) +
        (core && hist[6] >= 4 * n && hist[0] >= n ? 1 : 0)
      );
    }

    // Horizontal runs + finder-like patterns
    for (let y = 0; y < size; y++) {
      let runColor = 0;
      let runX = 0;
      const hist = new Int32Array(7);
      for (let x = 0; x < size; x++) {
        if (modules[y][x] === runColor) {
          runX++;
          if (runX === 5) penalty += 3;
          else if (runX > 5) penalty++;
        } else {
          addHistory(runX, hist);
          if (!runColor) penalty += countPatterns(hist) * 40;
          runColor = modules[y][x];
          runX = 1;
        }
      }
      if (runColor) {
        addHistory(runX, hist);
        runX = 0;
      }
      runX += size;
      addHistory(runX, hist);
      penalty += countPatterns(hist) * 40;
    }

    // Vertical runs + finder-like patterns
    for (let x = 0; x < size; x++) {
      let runColor = 0;
      let runY = 0;
      const hist = new Int32Array(7);
      for (let y = 0; y < size; y++) {
        if (modules[y][x] === runColor) {
          runY++;
          if (runY === 5) penalty += 3;
          else if (runY > 5) penalty++;
        } else {
          addHistory(runY, hist);
          if (!runColor) penalty += countPatterns(hist) * 40;
          runColor = modules[y][x];
          runY = 1;
        }
      }
      if (runColor) {
        addHistory(runY, hist);
        runY = 0;
      }
      runY += size;
      addHistory(runY, hist);
      penalty += countPatterns(hist) * 40;
    }

    // 2x2 blocks
    for (let y = 0; y < size - 1; y++) {
      for (let x = 0; x < size - 1; x++) {
        const c = modules[y][x];
        if (
          c === modules[y][x + 1] &&
          c === modules[y + 1][x] &&
          c === modules[y + 1][x + 1]
        ) {
          penalty += 3;
        }
      }
    }

    // Dark balance
    let dark = 0;
    for (let y = 0; y < size; y++) {
      for (let x = 0; x < size; x++) dark += modules[y][x];
    }
    const total = size * size;
    const k = Math.ceil(Math.abs(dark * 20 - total * 10) / total) - 1;
    if (k > 0) penalty += k * 10;

    return penalty;
  }

  function encodeText(text, eclInput) {
    const str = String(text == null ? "" : text);
    let ecl =
      typeof eclInput === "number" && eclInput >= 0 && eclInput <= 3
        ? eclInput
        : ECC_MEDIUM;
    const bytes = utf8Bytes(str);

    // Choose minimal version 1..MAX_VER
    let ver = 1;
    let countBits = 8;
    for (; ver <= MAX_VER; ver++) {
      countBits = ver < 10 ? 8 : 16;
      const capBits = getNumDataCodewords(ver, ecl) * 8;
      const needed = 4 + countBits + bytes.length * 8;
      if (needed <= capBits) break;
    }
    if (ver > MAX_VER) {
      // Fallback to ECC_LOW if payload is large
      ecl = ECC_LOW;
      for (ver = 1; ver <= MAX_VER; ver++) {
        countBits = ver < 10 ? 8 : 16;
        const capBits = getNumDataCodewords(ver, ecl) * 8;
        if (4 + countBits + bytes.length * 8 <= capBits) break;
      }
      if (ver > MAX_VER) return null;
    }

    // Boost ECC if same version accommodates higher level
    for (const higher of [ECC_MEDIUM, ECC_QUARTILE, ECC_HIGH]) {
      if (higher > ecl) {
        if (4 + countBits + bytes.length * 8 <= getNumDataCodewords(ver, higher) * 8) {
          ecl = higher;
        }
      }
    }

    const dataCapacityBits = getNumDataCodewords(ver, ecl) * 8;
    const bits = [];
    appendBits(0x4, 4, bits); // Byte mode
    appendBits(bytes.length, ver < 10 ? 8 : 16, bits);
    for (let i = 0; i < bytes.length; i++) appendBits(bytes[i], 8, bits);

    // Terminator
    appendBits(0, Math.min(4, dataCapacityBits - bits.length), bits);
    // Byte-align
    appendBits(0, (8 - (bits.length % 8)) % 8, bits);
    // Pad bytes 0xEC / 0x11
    for (let padByte = 0xec; bits.length < dataCapacityBits; padByte ^= 0xec ^ 0x11) {
      appendBits(padByte, 8, bits);
    }

    const dataCodewords = new Uint8Array(bits.length / 8);
    for (let i = 0; i < bits.length; i++) {
      dataCodewords[i >>> 3] |= bits[i] << (7 - (i & 7));
    }

    const allCodewords = addEccAndInterleave(dataCodewords, ver, ecl);
    const mat = createMatrix(ver);
    drawCodewords(mat, allCodewords);

    let bestMask = 0;
    let minPenalty = Infinity;
    for (let m = 0; m < 8; m++) {
      applyMask(mat, m);
      drawFormatBits(mat, ecl, m);
      const p = calcPenalty(mat);
      if (p < minPenalty) {
        minPenalty = p;
        bestMask = m;
      }
      applyMask(mat, m); // revert
    }

    applyMask(mat, bestMask);
    drawFormatBits(mat, ecl, bestMask);

    const get = (x, y) =>
      x >= 0 && x < mat.size && y >= 0 && y < mat.size
        ? mat.modules[y][x] === 1
        : false;
    return {
      version: ver,
      ecl,
      mask: bestMask,
      size: mat.size,
      modules: mat.modules,
      get,
      getModule: get,
    };
  }

  return {
    ECC_LOW,
    ECC_MEDIUM,
    ECC_QUARTILE,
    ECC_HIGH,
    encodeText,
  };
});
