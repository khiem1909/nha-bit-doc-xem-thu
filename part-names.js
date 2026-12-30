// © 2026 Công ty TNHH Di Sản Số (disansohoa.com). Bảo lưu mọi quyền. Được tham khảo khi ghi rõ nguồn; nghiêm cấm sao chép khi chưa xin phép. Xem LICENSE.md
// ============================================================================
// ĐỌC TÊN CẤU KIỆN của tệp Cau_kien_nha_bit_doc_5_gian.fbx
//
// Tên trong tệp do người dựng mô hình đặt, có quy luật:
//   "VR3 - Cột cái H7000.001"                 → cấu kiện thuộc một BỘ VÌ (VR, VR2 … VR6)
//   "Gian 3 - Hoành mái dưới - hàng 2 trái"   → cấu kiện chạy dọc nhà, thuộc một GIAN
//   "Cube", "Cube.001"                        → hai tấm ván dong của vì VR chưa được đặt tên
// Mô-đun này chỉ tách tên thành các trường; không suy đoán gì về hình học.
// Dùng chung cho scripts/import_fbx.mjs (Node) và public/assembly.js (trình duyệt).
// ============================================================================

const RULES = [
  // [biểu thức khớp phần tên sau tiền tố, loại]
  [/^Chân đá cột cái/, 'da_cai'],
  [/^Trụ đá cột hiên/, 'da_quan'],
  [/^Cột cái/, 'cot_cai'],
  [/^Cột ngắn/, 'cot_quan'],
  [/^Cột trốn/, 'cot_tron'],
  [/^Bẩy/, 'bay'],
  [/^Ván dong/, 'van_dong'],
  [/^Xà nách/, 'xa_nach'],
  [/^Xà\/?nghé/, 'xa_nghe'],
  [/^Nghé kê/, 'nghe_ke'],
  [/^Nghé/, 'nghe'],
  [/^Đầu dư/, 'dau_du'],
  [/^Câu đầu/, 'cau_dau'],
  [/^Con chồng/, 'con_chong'],
  [/^Rường bụng/, 'ruong_bung'],
  [/^Đầu thú/, 'dau_thu'],
  [/^Đôi cánh/, 'doi_canh'],
  [/^Guốc/, 'guoc'],
  [/^Đấu đầu cột cái/, 'dau_dau_cot_cai'],
  [/^Đấu đầu cột quân/, 'dau_dau_cot_quan'],
  [/^Đấu ôm cột/, 'dau_om_cot'],
  [/^Đấu ba/, 'dau_ba'],
  [/^Đấu .*có rãnh/, 'dau_ranh'],
  [/^Đấu/, 'dau'],
  [/^Đinh đấu đầu cột cái/, 'dinh_dau_dau_cot_cai'],
  [/^Đinh đấu đầu cột quân/, 'dinh_dau_dau_cot_quan'],
  [/^Đinh đấu ba/, 'dinh_dau_ba'],
  [/^Đinh đấu .*có rãnh/, 'dinh_dau_ranh'],
  [/^Đinh đấu/, 'dinh_dau'],
  [/^Đinh nghé kê/, 'dinh_nghe_ke'],
  [/^Đinh hoành gộp rui/, 'dinh_hoanh_gop'],
  [/^Đinh rui/, 'dinh_rui'],
  [/^Chốt thượng lương/, 'chot_thuong_luong'],
  [/^Chốt hoành/, 'chot_hoanh'],
  [/^Chêm giữa hai con chồng/, 'chem_cot_tron'],
  [/^Chêm trên con chồng/, 'chem_con_chong'],
  [/^Chêm trên nghé/, 'chem_nghe'],
  [/^Chêm trên xà nách/, 'chem_xa_nach'],
  [/^Nêm trên con chồng/, 'nem_con_chong'],
  [/^Nêm xà dọc cột cái/, 'nem_xa_doc_cai'],
  [/^Nêm xà dọc cột quân/, 'nem_xa_doc_quan'],
  [/^Xà hồi cột cái/, 'xa_hoi'],
  [/^Xà dọc cột cái/, 'xa_doc_cai'],
  [/^Xà dọc cột quân/, 'xa_doc_quan'],
  [/^Hoành gộp rui/, 'hoanh_gop'],
  [/^Hoành đầu cột/, 'hoanh_dau_cot'],
  [/^Hoành mái/, 'hoanh'],
  [/^Thượng lương/, 'thuong_luong'],
  [/^Tàu mái/, 'tau_mai'],
  [/^Lá tàu/, 'la_tau'],
  [/^Khóa then co/, 'khoa_then_co'],
  [/^Then co/, 'then_co'],
  [/^Rui/, 'rui'],
  [/^Mè/, 'me'],
];

/**
 * @param {string} raw tên gốc trong Blender (hoặc tên đã bị thay khoảng trắng bằng "_")
 * @returns {{scope:'vi'|'gian'|null, vi:string|null, gian:number|null, kind:string, label:string,
 *            side:-1|0|1, tier:'duoi'|'tren'|null, row:string|null, level:number|null,
 *            face:'truoc'|'sau'|null, seq:number|null, dup:number, stub:boolean}}
 */
export function parsePartName(raw) {
  const s = String(raw).normalize('NFC').replace(/_/g, ' ').replace(/\s+/g, ' ').trim();
  const out = { scope: null, vi: null, gian: null, kind: 'khac', label: s, side: 0, tier: null, row: null, level: null, face: null, seq: null, dup: 0, stub: false };

  let rest = s;
  let m = s.match(/^(VR\d*) - (.+)$/);
  if (m) {
    out.scope = 'vi';
    out.vi = m[1];
    rest = m[2];
  } else if ((m = s.match(/^Gian (\d+) - (.+)$/))) {
    out.scope = 'gian';
    out.gian = Number(m[1]);
    rest = m[2];
  } else if (/^Cube/.test(s)) {
    out.scope = 'vi';
    out.vi = 'VR';
    rest = 'Ván dong' + s.slice(4);
  }

  // Hậu tố nhân bản của Blender: ".001"
  const dup = rest.match(/\.(\d{3})$/);
  if (dup) {
    out.dup = Number(dup[1]);
    rest = rest.slice(0, -4);
  }
  out.label = rest;

  for (const [re, kind] of RULES) {
    if (re.test(rest)) {
      out.kind = kind;
      break;
    }
  }

  // Xà dọc cột cái mang hậu tố nhân bản là 8 đoạn xà ngắn thò ra ngoài hai vì hồi (tên chưa sửa trong tệp)
  if (out.kind === 'xa_doc_cai' && out.dup > 0) {
    out.kind = 'xa_hoi';
    out.stub = true;
  }

  if (/ trái\b|\(trái\)/.test(rest)) out.side = -1;
  else if (/ phải\b|\(phải\)/.test(rest)) out.side = 1;
  // Đoạn xà hồi đặt tên theo bản gốc "trái" dù nằm cả hai bên → để hình học quyết định
  if (out.stub) out.side = 0;

  if (/mái dưới/.test(rest)) out.tier = 'duoi';
  else if (/mái trên/.test(rest)) out.tier = 'tren';

  if (/diềm/.test(rest)) out.row = 'diem';
  else if (/đầu cột quân/.test(rest)) out.row = 'dau_cot_quan';
  else if (/đầu cột cái/.test(rest)) out.row = 'dau_cot_cai';
  else if ((m = rest.match(/hàng (\d+)/))) out.row = 'hang_' + m[1];

  if ((m = rest.match(/tầng (\d+)/)) && !out.stub) out.level = Number(m[1]);
  if (/ trước$/.test(rest)) out.face = 'truoc';
  else if (/ sau$/.test(rest)) out.face = 'sau';

  // Số thứ tự cuối tên: "Rui mái dưới trái 07", "Then co 2 mái dưới phải"
  if ((m = rest.match(/ (\d{1,2})$/))) out.seq = Number(m[1]);
  else if ((m = rest.match(/^(?:Khóa then co|Then co) (\d+)/))) out.seq = Number(m[1]);

  return out;
}

/** Thứ tự các bộ vì dọc nhà, từ hồi +Z sang hồi −Z, và gian nằm giữa hai vì kề nhau. */
export const VI_ORDER = ['VR5', 'VR3', 'VR', 'VR2', 'VR4', 'VR6'];
export const GIAN_BETWEEN = { 1: ['VR5', 'VR3'], 2: ['VR3', 'VR'], 3: ['VR', 'VR2'], 4: ['VR2', 'VR4'], 5: ['VR4', 'VR6'] };
/** Tên gọi hiển thị: đánh số vì từ 1 đến 6 theo chiều dọc nhà, giữ mã gốc trong ngoặc. */
export const VI_LABEL = Object.fromEntries(VI_ORDER.map((v, i) => [v, `Vì ${i + 1} (${v})`]));
