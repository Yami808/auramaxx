// Fabrique une petite vidéo MP4 (H.264) sans outil externe, pour les exemples.
// Chaque image est codée en macroblocs « I_PCM » : les pixels sont écrits tels quels, sans compression.
// C'est volumineux mais très simple, et tous les décodeurs H.264 savent le lire.

// --- Écriture bit à bit (Exp-Golomb pour les champs ue/se) ---------------------------
class Bits {
  constructor() {
    this.bytes = [];
    this.cur = 0;
    this.n = 0;
  }
  bit(b) {
    this.cur = (this.cur << 1) | (b & 1);
    if (++this.n === 8) {
      this.bytes.push(this.cur);
      this.cur = 0;
      this.n = 0;
    }
  }
  u(value, count) {
    for (let i = count - 1; i >= 0; i--) this.bit((value >>> i) & 1);
  }
  ue(value) {
    const v = value + 1;
    const len = 32 - Math.clz32(v);
    this.u(0, len - 1);
    this.u(v, len);
  }
  se(value) {
    this.ue(value <= 0 ? -2 * value : 2 * value - 1);
  }
  align() {
    while (this.n) this.bit(0);
  }
  trailing() {
    this.bit(1);
    this.align();
  }
}

// En-tête NAL + octets d'échappement (00 00 0x → 00 00 03 0x).
function nal(type, refIdc, rbsp) {
  const out = [(refIdc << 5) | type];
  let zeros = 0;
  for (const b of rbsp) {
    if (zeros >= 2 && b <= 3) {
      out.push(3);
      zeros = 0;
    }
    out.push(b);
    zeros = b === 0 ? zeros + 1 : 0;
  }
  return Buffer.from(out);
}

const PROFILE = 66; // Baseline
const COMPAT = 0xc0; // contraintes 0 et 1 : « Constrained Baseline »
const LEVEL = 30;

function sps(mbW, mbH) {
  const b = new Bits();
  b.u(PROFILE, 8);
  b.u(COMPAT, 8);
  b.u(LEVEL, 8);
  b.ue(0); // seq_parameter_set_id
  b.ue(0); // log2_max_frame_num_minus4
  b.ue(2); // pic_order_cnt_type : ordre d'affichage = ordre de décodage
  b.ue(1); // max_num_ref_frames
  b.u(0, 1); // gaps_in_frame_num_value_allowed_flag
  b.ue(mbW - 1);
  b.ue(mbH - 1);
  b.u(1, 1); // frame_mbs_only_flag
  b.u(1, 1); // direct_8x8_inference_flag
  b.u(0, 1); // frame_cropping_flag
  b.u(0, 1); // vui_parameters_present_flag
  b.trailing();
  return nal(7, 3, b.bytes);
}

function pps() {
  const b = new Bits();
  b.ue(0); // pic_parameter_set_id
  b.ue(0); // seq_parameter_set_id
  b.u(0, 1); // entropy_coding_mode_flag (CAVLC)
  b.u(0, 1); // bottom_field_pic_order_in_frame_present_flag
  b.ue(0); // num_slice_groups_minus1
  b.ue(0); // num_ref_idx_l0_default_active_minus1
  b.ue(0); // num_ref_idx_l1_default_active_minus1
  b.u(0, 1); // weighted_pred_flag
  b.u(0, 2); // weighted_bipred_idc
  b.se(0); // pic_init_qp_minus26
  b.se(0); // pic_init_qs_minus26
  b.se(0); // chroma_qp_index_offset
  b.u(0, 1); // deblocking_filter_control_present_flag
  b.u(0, 1); // constrained_intra_pred_flag
  b.u(0, 1); // redundant_pic_cnt_present_flag
  b.trailing();
  return nal(8, 3, b.bytes);
}

// Une image IDR : y, u, v en 4:2:0 (valeurs 1..255, le 0 étant interdit dans les PCM des anciens profils).
function idrSlice(frame, mbW, mbH, idrPicId) {
  const { y, u, v, width } = frame;
  const b = new Bits();
  b.ue(0); // first_mb_in_slice
  b.ue(7); // slice_type : I (toutes les tranches de l'image)
  b.ue(0); // pic_parameter_set_id
  b.u(0, 4); // frame_num
  b.ue(idrPicId);
  b.u(0, 1); // no_output_of_prior_pics_flag
  b.u(0, 1); // long_term_reference_flag
  b.se(0); // slice_qp_delta
  const cw = width / 2;
  for (let my = 0; my < mbH; my++) {
    for (let mx = 0; mx < mbW; mx++) {
      b.ue(25); // mb_type : I_PCM
      b.align(); // pcm_alignment_zero_bit
      for (let r = 0; r < 16; r++) for (let c = 0; c < 16; c++) b.u(y[(my * 16 + r) * width + mx * 16 + c], 8);
      for (const plane of [u, v]) for (let r = 0; r < 8; r++) for (let c = 0; c < 8; c++) b.u(plane[(my * 8 + r) * cw + mx * 8 + c], 8);
    }
  }
  b.trailing();
  return nal(5, 3, b.bytes);
}

const clamp = (x) => Math.max(1, Math.min(255, Math.round(x)));

// Convertit une image RGB (fn(x, y) -> [r, g, b]) en plans YUV 4:2:0.
function toYuv(width, height, fn) {
  const y = new Uint8Array(width * height);
  const u = new Uint8Array((width * height) / 4);
  const v = new Uint8Array((width * height) / 4);
  for (let j = 0; j < height; j++) {
    for (let i = 0; i < width; i++) {
      const [r, g, b] = fn(i, j);
      y[j * width + i] = clamp(16 + (65.738 * r + 129.057 * g + 25.064 * b) / 256);
      if (i % 2 === 0 && j % 2 === 0) {
        const k = (j / 2) * (width / 2) + i / 2;
        u[k] = clamp(128 + (-37.945 * r - 74.494 * g + 112.439 * b) / 256);
        v[k] = clamp(128 + (112.439 * r - 94.154 * g - 18.285 * b) / 256);
      }
    }
  }
  return { y, u, v, width };
}

// --- Boîtes MP4 ------------------------------------------------------------------------
const u8 = (n) => Buffer.from([n & 0xff]);
const u16 = (n) => {
  const b = Buffer.alloc(2);
  b.writeUInt16BE(n);
  return b;
};
const u32 = (n) => {
  const b = Buffer.alloc(4);
  b.writeUInt32BE(n >>> 0);
  return b;
};
const box = (type, ...parts) => {
  const body = Buffer.concat(parts);
  return Buffer.concat([u32(body.length + 8), Buffer.from(type, 'latin1'), body]);
};
const full = (type, version, flags, ...parts) => box(type, u8(version), u8(flags >> 16), u16(flags & 0xffff), ...parts);
const MATRIX = Buffer.concat([0x10000, 0, 0, 0, 0x10000, 0, 0, 0, 0x40000000].map(u32));

/**
 * @param {{ width: number, height: number, fps: number, frames: ((x: number, y: number) => number[])[], location?: string }} options
 *   width et height multiples de 16 ; frames : une fonction de dessin par image ;
 *   location : position façon ISO 6709 écrite dans udta/©xyz, comme le font les téléphones.
 * @returns {Uint8Array}
 */
export function tinyMp4({ width, height, fps, frames, location }) {
  const mbW = width / 16;
  const mbH = height / 16;
  const spsNal = sps(mbW, mbH);
  const ppsNal = pps();
  const samples = frames.map((fn, i) => {
    const slice = idrSlice(toYuv(width, height, fn), mbW, mbH, i % 2);
    return Buffer.concat([u32(slice.length), slice]);
  });
  const timescale = 1000;
  const delta = Math.round(timescale / fps);
  const duration = delta * samples.length;

  const avcC = box('avcC', u8(1), u8(PROFILE), u8(COMPAT), u8(LEVEL), u8(0xff), u8(0xe1), u16(spsNal.length), spsNal, u8(1), u16(ppsNal.length), ppsNal);
  const avc1 = box(
    'avc1',
    Buffer.alloc(6), u16(1), // réservé, data_reference_index
    Buffer.alloc(16), u16(width), u16(height),
    u32(0x480000), u32(0x480000), u32(0), u16(1),
    Buffer.alloc(32), u16(0x18), u16(0xffff),
    avcC,
  );
  const stbl = (chunkOffset) =>
    box(
      'stbl',
      full('stsd', 0, 0, u32(1), avc1),
      full('stts', 0, 0, u32(1), u32(samples.length), u32(delta)),
      full('stsc', 0, 0, u32(1), u32(1), u32(samples.length), u32(1)),
      full('stsz', 0, 0, u32(0), u32(samples.length), ...samples.map((s) => u32(s.length))),
      full('stco', 0, 0, u32(1), u32(chunkOffset)),
    );
  const udta = location
    ? box('udta', box('©xyz', u16(Buffer.byteLength(location)), u16(0x15c7), Buffer.from(location)))
    : Buffer.alloc(0);
  const moov = (chunkOffset) =>
    box(
      'moov',
      full('mvhd', 0, 0, u32(0), u32(0), u32(timescale), u32(duration), u32(0x10000), u16(0x100), Buffer.alloc(10), MATRIX, Buffer.alloc(24), u32(2)),
      box(
        'trak',
        full('tkhd', 0, 3, u32(0), u32(0), u32(1), u32(0), u32(duration), Buffer.alloc(8), u16(0), u16(0), u16(0), u16(0), MATRIX, u32(width << 16), u32(height << 16)),
        box(
          'mdia',
          full('mdhd', 0, 0, u32(0), u32(0), u32(timescale), u32(duration), u16(0x55c4), u16(0)),
          full('hdlr', 0, 0, u32(0), Buffer.from('vide'), Buffer.alloc(12), Buffer.from('VideoHandler\0')),
          box(
            'minf',
            full('vmhd', 0, 1, Buffer.alloc(8)),
            box('dinf', full('dref', 0, 0, u32(1), full('url ', 0, 1))),
            stbl(chunkOffset),
          ),
        ),
      ),
      udta,
    );
  const ftyp = box('ftyp', Buffer.from('isom'), u32(0x200), Buffer.from('isomiso2avc1mp41'));
  // moov avant mdat (« fast start ») : on calcule sa taille avec un décalage provisoire.
  const offset = ftyp.length + moov(0).length + 8;
  return new Uint8Array(Buffer.concat([ftyp, moov(offset), box('mdat', ...samples)]));
}
