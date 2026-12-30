// © 2026 Công ty TNHH Di Sản Số (disansohoa.com). Bảo lưu mọi quyền. Được tham khảo khi ghi rõ nguồn; nghiêm cấm sao chép khi chưa xin phép. Xem LICENSE.md
// ============================================================================
// TRÌNH TỰ LẮP DỰNG NHÀ BÍT ĐỐC 5 GIAN — 18 bước
//
// Thứ tự và cách lắp do người dựng mô hình cung cấp (2026-12-30, sửa lần 2 cùng ngày).
// Mô-đun này chỉ diễn lại thứ tự đó; mọi cao độ, chiều sâu mộng, khoảng tụt của mộng thắt,
// lỗ đinh thông hay kín, hướng chèn nêm đều ĐO TRÊN MÔ HÌNH (lúc chạy hoặc lúc nhập FBX),
// không gõ tay.
//
// Chuyển động theo đúng lỗ mộng trên mô hình:
//   • cột quân: rãnh đầu cột hở đỉnh → bẩy lùa từ đầu cột vào, xà nách thả từ trên xuống;
//   • MỘNG THẮT (xà nách, xà dọc, con chồng, nghé): phần dưới lỗ mộng có gờ hẹp, cao đúng bằng
//     con chêm / nêm chèn phía trên. Thân mộng phải vào ở chỗ CAO NHẤT của lỗ mộng rồi tụt
//     xuống cho gờ thắt khóa lại;
//   • xà nách: cột cái nghiêng ra, xà nách hạ xuống trong lúc cột cái dựng dần lên;
//   • xà dọc: hai bộ vì nghiêng ra, thả xà xuống ngang đỉnh lỗ mộng, dựng vì lên ngậm mộng,
//     rồi xà tụt xuống khớp mộng thắt;
//   • đinh gỗ cắm SAU khi đặt đấu; riêng đấu không có lỗ thông từ trên xuống thì đặt đinh trước;
//   • mọi con chêm, nêm đều chèn theo chiều NGANG.
//
// Mô-đun không phụ thuộc giao diện: nhận danh sách mesh, trả về dòng thời gian và hàm
// pose(t) đặt vị trí / góc xoay / ẩn hiện cho từng cấu kiện.
// ============================================================================
import * as THREE from 'three';
import { parsePartName, VI_ORDER, GIAN_BETWEEN, VI_LABEL } from './part-names.js';

const rad = (deg) => (deg * Math.PI) / 180;
const easeInOut = (u) => (u < 0.5 ? 4 * u * u * u : 1 - Math.pow(-2 * u + 2, 3) / 2);
const Z3 = [0, 0, 0];

/**
 * Những chỗ quy trình 18 bước không nêu rõ. Cả bốn giá trị mặc định dưới đây đã được người dựng
 * mô hình xác nhận ngày 2026-12-30; các giá trị khác giữ lại để đổi nhanh nếu cần.
 */
export const DEFAULT_OPTIONS = {
  // Chồng đấu ôm cột – nghé – xà nghé – đầu dư trong rãnh đầu cột cái: 'sau_xa_doc' (đầu bước 9) | 'truoc_xa_doc' (cuối bước 7)
  dauCot: 'sau_xa_doc',
  // Ván dong trên lưng bẩy: 'buoc_11' (ngay trước đấu ba) | 'cung_bay' (lắp cùng bẩy ở bước 2) | 'truoc_xa_nach' (đặt lên bẩy ngay trước khi thả xà nách)
  vanDong: 'buoc_11',
  // Nghé kê (gối tàu mái): 'buoc_14' (ngay trước tàu mái) | 'buoc_11' (cùng các đấu) | 'buoc_12' (cùng dép hoành)
  ngheKe: 'buoc_14',
  // Nêm trên con chồng trên cùng của cột cái: 'sau_con_chong' (chèn ngay ở bước 11) | 'cuoi' (bước 18).
  // Đo trên mô hình: sau khi đặt guốc, khe giữa mặt cột và guốc còn 17 cm, nêm dài 24 cm không chèn ngang vào được,
  // nên chèn ngay sau con chồng. Người dựng mô hình xác nhận giữ ở bước 11 (2026-12-30).
  nemConChong: 'sau_con_chong',
};

// ----------------------------------------------------------------------------
// 18 BƯỚC (thuyết minh + máy quay)
// Thứ tự sau lần sửa 2: giữ 1–14; "hoành gộp chân rui" (cũ là bước 17) lên trước rui; rồi rui, mè, hoàn thành.
// ----------------------------------------------------------------------------
const SRC = 'Quy trình của người dựng mô hình';
export const STEPS = [
  {
    short: 'Chân tảng',
    title: 'Đặt chân tảng đúng vị trí lưới cột',
    rule: `${SRC}, bước 1. Cột kê trên chân tảng, không chôn (NA-CK §2.1).`,
    desc: 'Đặt 12 chân đá cột cái và 12 trụ đá cột hiên theo lưới 6 bộ vì: gian giữa rộng 4,36 m, bốn gian bên mỗi gian 3,03 m; cột cái cách nhau 5,25 m, cột quân đứng ngoài cột cái 1,75 m.',
    cam: { pos: [15.5, 14, 19.5], target: [0, 0.2, 0] },
  },
  {
    short: 'Bẩy vào cột quân',
    title: 'Lắp bẩy hiên vào cột quân',
    rule: `${SRC}, bước 2. Đầu cột quân xẻ rãnh hở đỉnh, đáy rãnh vát theo độ dốc bẩy (đo trên mô hình).`,
    desc: 'Cột quân còn nằm dưới đất, rãnh đầu cột quay ngang. Bẩy lùa từ đầu cột vào hết rãnh. Làm sẵn cho cả 12 cột quân.',
    cam: { pos: [19.5, 8.5, 12.5], target: [4.2, 0.6, 1.0] },
  },
  {
    short: 'Dựng cột cái',
    title: 'Dựng cột cái',
    rule: `${SRC}, bước 3. Bắt đầu từ bộ vì gian giữa (CQT tr.149–154).`,
    desc: 'Dựng cột cái bên trái của vì 3 (VR): kéo cột đứng dậy rồi hạ chân cột lên mặt chân đá.',
    cam: { pos: [-13.5, 6.2, 12.5], target: [-3.2, 3.4, 2.4] },
  },
  {
    short: 'Dựng cột hiên có bẩy',
    title: 'Dựng cột hiên đã có bẩy vào đúng vị trí',
    rule: `${SRC}, bước 4.`,
    desc: 'Cột quân mang sẵn bẩy được dựng đứng, đưa vào tim trụ đá rồi hạ xuống. Mũi bẩy quay ra ngoài hiên.',
    cam: { pos: [-14.5, 5.6, 11.5], target: [-4.4, 2.6, 2.4] },
  },
  {
    short: 'Xà nách',
    title: 'Lồng xà nách nối cột cái với cột quân',
    rule: `${SRC}, bước 5: nghiêng cột cái ra → xà nách hạ từ trên xuống vào cột quân, cột cái dựng dần lên cùng lúc cho hai bên khớp dần với nhau.`,
    desc: 'Xà nách có mộng thắt: phần dưới lỗ mộng ở cột cái có gờ hẹp cao 7,4 cm giữ không cho xà trôi ra ngoài, nên không thể đặt xà xong rồi mới ép cột vào. Cột cái nghiêng đầu vào lòng nhà; xà nách hạ từ trên xuống rãnh đầu cột quân trong lúc cột cái từ từ dựng thẳng lên. Khi cột đứng thẳng thì thân mộng đã nằm trong lỗ mộng, xà tụt nốt xuống ôm lấy gờ thắt.',
    cam: { pos: [-11.5, 5.4, 9.6], target: [-3.6, 3.5, 2.3] },
  },
  {
    short: 'Phía đối diện',
    title: 'Làm tương tự tại phía đối diện',
    rule: `${SRC}, bước 6.`,
    desc: 'Lặp lại ba thao tác vừa rồi cho nửa bên phải của vì 3: dựng cột cái, dựng cột quân có bẩy, nghiêng cột cái rồi hạ xà nách trong lúc cột dựng dần lên.',
    cam: { pos: [13.5, 6.0, 12.0], target: [3.4, 3.3, 2.4] },
  },
  {
    short: 'Bộ vì bên cạnh',
    title: 'Làm tương tự với bộ vì bên cạnh',
    rule: `${SRC}, bước 7. Thứ tự từ gian giữa ra hai bên (đã xác nhận).`,
    desc: 'Dựng vì 4 (VR2) để đủ hai vì gian giữa, rồi lần lượt vì 2 và 5, vì 1 và 6. Mỗi vì gồm hai cột cái, hai cột quân có bẩy và hai xà nách, lắp đúng như các bước 3–6.',
    cam: { pos: [18.5, 10, 21], target: [0, 3.4, 0] },
  },
  {
    short: 'Xà dọc',
    title: 'Lắp xà dọc vào hàng cột quân và hàng cột cái',
    rule: `${SRC}, bước 8: nghiêng hai bộ vì sang hai bên → thả xà xuống ngang chỗ cao nhất của lỗ mộng → dựng hai bộ vì lên khớp với xà → xà từ từ tụt xuống khớp mộng thắt.`,
    desc: 'Lỗ mộng xà dọc cao hơn thân mộng 14 cm (cột quân 11,5 cm) và phần dưới có gờ thắt cao đúng bằng khoảng đó. Xà được thả xuống ngang chỗ cao nhất của lỗ mộng, hai bộ vì dựng lên ngậm thân mộng, rồi xà tụt xuống cho gờ thắt khóa lại. Gian giữa trước; ở các gian bên chỉ vì ngoài nghiêng, xà tra mộng vào vì trong trước. Sau cùng tra 12 đoạn xà hồi. Khoảng lỗ mộng hở phía trên sẽ chèn nêm ở bước 18.',
    cam: { pos: [23, 7.2, 4.5], target: [0, 4.3, 0] },
  },
  {
    short: 'Đấu đầu cột cái',
    title: 'Đặt đấu lên ngọn cột cái',
    rule: `${SRC}, bước 9. Nghé, xà nghé, đầu dư lắp ngay trước khi đặt đấu (đã xác nhận). Đinh gỗ cắm sau khi đặt đấu; đấu không có lỗ thông thì đặt đinh trước.`,
    desc: 'Hai tấm nghé là mộng thắt: lùa ngang vào chỗ cao nhất của lỗ mộng ở mặt ngoài cột rồi hạ xuống 7 cm, chèn chêm ngang lên trên. Xà nghé và đầu dư thả từ đỉnh cột xuống rãnh (đoạn qua cột của đầu dư thắt còn 12 cm). Trên mô hình, đấu có rãnh trên nghé và đấu đầu cột cái đều là lỗ đinh kín, nên ở đây đặt đinh trước rồi mới đặt đấu.',
    cam: { pos: [-9.5, 9.4, 9.2], target: [-2.7, 7.0, 2.3] },
  },
  {
    short: 'Câu đầu',
    title: 'Đặt câu đầu lên ngọn cột cái',
    rule: `${SRC}, bước 10.`,
    desc: 'Câu đầu dài 6,21 m hạ từ trên xuống hai đấu đầu cột cái, khóa hai nửa của mỗi bộ vì. Gian giữa trước, rồi ra hai hồi.',
    cam: { pos: [10.5, 11.5, 15], target: [0, 7.4, 0.5] },
  },
  {
    short: 'Đấu · con chồng · trụ trốn',
    title: 'Đặt các đấu, con chồng, trụ trốn từ dưới lên',
    rule: `${SRC}, bước 11: cái nào nằm dưới đặt trước; mỗi con chồng đâm vào chỗ cao nhất của lỗ mộng của nó rồi từ từ hạ xuống để chốt khớp nối; chêm chèn ngang.`,
    desc: 'Mái dưới: ván dong, đấu ba, đấu đầu cột quân. Cột cái có ba lỗ mộng xếp liền nhau: con chồng 1 đâm vào chỗ cao nhất của lỗ mộng 1 rồi hạ xuống 8,2 cm cho gờ thắt khóa lại, chèn chêm ngang lên trên; con chồng 2 và 3 làm tương tự với lỗ mộng 2 và 3. Mái trên: đấu trên lưng câu đầu, hai cặp cột trốn, các con chồng tra vào lỗ mộng cột trốn theo cùng cách, rường bụng. Đinh gỗ cắm sau khi đặt đấu, trừ đấu ba và đấu trên đầu cột trốn ngoài là lỗ kín. Nêm trên con chồng 3 cũng chèn ngang ngay ở bước này, vì đặt guốc xong thì khe còn lại (17 cm) ngắn hơn nêm (24 cm).',
    cam: { pos: [-12.5, 8.4, 11.5], target: [-1.9, 6.3, 2.2] },
  },
  {
    short: 'Dép hoành',
    title: 'Đặt dép hoành lên các vị trí',
    rule: `${SRC}, bước 12. Mỗi hoành có một điểm đỡ gọi được tên (NA-CK §2.4 quy tắc 5).`,
    desc: 'Đặt 96 guốc (dép hoành) 15 × 15 × 60 cm lên đầu các con chồng, từ dưới lên. Trên đấu giữa lưng rường bụng đặt đầu thú làm dép cho thượng lương, hai cánh lùa ngang vào rãnh đầu thú.',
    cam: { pos: [-13, 10.8, 12], target: [-1.4, 6.9, 1.2] },
  },
  {
    short: 'Hoành',
    title: 'Đặt hoành và xà thế hoành',
    rule: `${SRC}, bước 13. Hoành nối nhau bằng mộng áp chồng một chiều dọc nhà (đo trên mô hình): thanh có đầu nằm dưới đặt trước.`,
    desc: 'Đặt từng hàng từ diềm lên nóc: hoành 18 × 18 cm vào lòng guốc, thanh 25 × 25 cm thế chỗ hoành trên đầu cột quân và đầu cột cái. Theo mối nối áp của mô hình, mái trái đặt lần lượt từ gian 5 về gian 1, mái phải từ gian 1 về gian 5. Đóng chốt hoành xuyên qua mối nối xuống guốc. Sau cùng đặt thượng lương lên đầu thú, từ gian 5 về gian 1, rồi đóng chốt.',
    cam: { pos: [18, 13, 19], target: [0, 6.3, 0] },
  },
  {
    short: 'Tàu mái · then co',
    title: 'Đặt tàu mái, lá mái, xỏ then co, đóng chốt',
    rule: `${SRC}, bước 14: tàu mái gian giữa đặt trước, các gian bên đặt xuống rồi trượt vào khớp nối.`,
    desc: 'Đặt nghé kê ở mũi bẩy và mũi đầu dư. Tàu mái gian giữa đặt trước; tàu mái các gian bên đặt xuống rồi trượt dọc nhà vào khớp nối (mộng lưỡi dài 20 cm). Lá mái nối cùng kiểu nên làm tương tự, rồi cắm đinh nghé kê xuyên qua lá mái xuống nghé kê. Xỏ then co từ ngoài tàu mái vào trong và đóng chốt khóa ở đuôi then.',
    cam: { pos: [-15.5, 6.6, 9.5], target: [-4.6, 4.3, 1.2] },
  },
  {
    short: 'Hoành gộp chân rui',
    title: 'Đóng hoành gộp chân rui',
    rule: `${SRC}: bước này trước là bước 17, nay làm ngay sau bước 14, trước khi đóng rui.`,
    desc: 'Đặt thanh gộp 9,7 × 12,4 cm lên lưng tàu mái mái dưới rồi ghim xuống tàu mái bằng đinh gỗ, làm chỗ tựa cho chân rui.',
    cam: { pos: [-14.5, 5.8, 8.5], target: [-5.2, 3.6, 1.2] },
  },
  {
    short: 'Rui',
    title: 'Đóng rui',
    rule: `${SRC} (trước là bước 15). Rui nằm trên hoành (NA-CK §2.2).`,
    desc: 'Rải 344 thanh rui lên lưng hoành của bốn mặt mái, từ gian giữa ra hai hồi; chân rui mái dưới tì vào hoành gộp. Sau đó đóng đinh rui tại mỗi hoành.',
    cam: { pos: [19, 14.5, 19], target: [0, 6.4, 0] },
  },
  {
    short: 'Mè',
    title: 'Đóng mè',
    rule: `${SRC} (trước là bước 16).`,
    desc: 'Đặt 120 thanh mè 8,9 × 6,4 cm trên lưng rui, chạy dọc nhà, mỗi hàng nằm trên một hoành, từ diềm lên nóc.',
    cam: { pos: [-19, 14.5, 19], target: [0, 6.4, 0] },
  },
  {
    short: 'Chèn nêm · hoàn thành',
    title: 'Chèn nêm, hoàn thành',
    rule: `${SRC}: nêm chèn sau cùng, tất cả theo chiều ngang; bước 18 hoàn thành.`,
    desc: 'Chèn ngang 88 con nêm vào khoảng lỗ mộng còn hở phía trên thân mộng xà dọc (cột cái tầng 1–3 và cột quân), giữ xà không trồi khỏi gờ thắt. Khung nhà và hệ mái gỗ hoàn thành.',
    cam: { pos: [19.5, 10.5, 23.5], target: [0, 4.7, 0] },
  },
];

// ----------------------------------------------------------------------------
// DỰNG DÒNG THỜI GIAN
// ----------------------------------------------------------------------------
export function createAssembly(meshes, options = {}) {
  const opt = { ...DEFAULT_OPTIONS, ...options };

  // --- 1. Đo và đọc tên từng cấu kiện ---
  const parts = meshes.map((mesh) => {
    const id = mesh.userData.partId || mesh.name;
    const info = parsePartName(id);
    const box = new THREE.Box3().setFromObject(mesh);
    const c = box.getCenter(new THREE.Vector3());
    const base = mesh.userData.basePos ? mesh.userData.basePos.clone() : mesh.position.clone();
    return {
      mesh, id, info,
      kind: info.kind,
      vi: info.vi,
      gian: info.gian,
      side: info.side || (c.x < -0.05 ? -1 : c.x > 0.05 ? 1 : 0),
      box, c, base,
      y0: box.min.y,
      y1: box.max.y,
      // Các số đo ghi sẵn trong GLB lúc nhập FBX (scripts/import_fbx.mjs):
      axis: mesh.userData.axis || null, // hướng thân của cấu kiện nằm nghiêng (then co, rui…)
      lap: mesh.userData.lap || null, // mối nối áp ở đầu −Z và đầu +Z (−1 nằm dưới, +1 úp lên)
      slide: mesh.userData.slide || null, // hướng chèn ngang [x, z] của chêm / nêm
      slideTravel: mesh.userData.slideTravel || 0,
      pinOpen: mesh.userData.pinOpen || null, // cấu kiện có lỗ đinh thông lên mặt trên
      pinBlind: mesh.userData.pinBlind || null, // cấu kiện có lỗ đinh kín
      pivot: new THREE.Vector3(c.x, box.min.y, c.z), // tâm đáy
      track: [],
    };
  });
  const K = (kinds, pred) => {
    const set = Array.isArray(kinds) ? kinds : [kinds];
    return parts.filter((p) => set.includes(p.kind) && (!pred || pred(p)));
  };
  const one = (kind, vi, side) => parts.find((p) => p.kind === kind && p.vi === vi && p.side === side);
  const byId = new Map(parts.map((p) => [p.id, p]));
  const isWedge = (p) => p.kind.startsWith('chem_') || p.kind.startsWith('nem_');
  const isPin = (p) => /^(dinh_|chot_|khoa_)/.test(p.kind);
  const isColumn = (p) => p.kind === 'cot_cai' || p.kind === 'cot_quan' || p.kind === 'cot_tron';

  const viZ = {};
  for (const p of K('cot_cai')) viZ[p.vi] = p.c.z;
  const colTop = Math.max(...K('cot_cai').map((p) => p.y1));
  // Thứ tự "từ gian giữa ra hai bên": |z| nhỏ trước, cùng |z| thì đầu +Z trước, rồi trái trước phải
  const fromMiddle = (a, b) => Math.abs(a.c.z) - Math.abs(b.c.z) || b.c.z - a.c.z || a.c.x - b.c.x;
  const byHeight = (a, b) => a.y0 - b.y0 || fromMiddle(a, b);
  const VI_FROM_MIDDLE = [...VI_ORDER].sort((a, b) => Math.abs(viZ[a]) - Math.abs(viZ[b]) || viZ[b] - viZ[a]);

  // --- 2. Bộ dựng keyframe ---
  // Tư thế: off = tịnh tiến (hệ nhà); loc = tịnh tiến trong hệ của khối đang xoay; rot = góc Euler 'ZYX' quanh pivot.
  const REST = { off: Z3, loc: Z3, rot: Z3 };
  const isRest = (k) => k.off.every((x) => x === 0) && k.loc.every((x) => x === 0) && k.rot.every((x) => x === 0);
  let T = 0;
  const steps = [];
  const actions = [];

  const push = (p, t, ps) => p.track.push({ t, off: ps.off || Z3, loc: ps.loc || Z3, rot: ps.rot || Z3, pivot: ps.pivot || p.pivot });
  const last = (p) => p.track[p.track.length - 1];

  function record(t0, t1, label, list) {
    actions.push({ t0, t1, label, parts: list, step: steps.length - 1 });
  }

  /**
   * Đưa cấu kiện CHƯA có mặt vào. path(p) → các điểm đi qua [{off, loc, rot, pivot, w}];
   * điểm cuối mặc định là vị trí lắp khít, hoặc end(p) nếu cấu kiện dừng ở tư thế chờ.
   */
  function enter(list, path, { dur = 1.2, stagger = 0.1, gap = 0.25, label, end } = {}) {
    if (!list.length) return;
    list.forEach((p, i) => {
      if (p.track.length) throw new Error(`[assembly] ${p.id} được đưa vào hai lần`);
      const pts = [...[].concat(path(p)), end ? end(p) : REST];
      const w = pts.slice(0, -1).map((x) => x.w || 1);
      const sum = w.reduce((a, b) => a + b, 0);
      let t = T + i * stagger;
      pts.forEach((ps, k) => {
        push(p, t, ps);
        if (k < w.length) t += (dur * w[k]) / sum;
      });
    });
    const t1 = T + dur + stagger * (list.length - 1);
    record(T, t1, label, list);
    T = t1 + gap;
  }

  /** Chuyển cấu kiện ĐÃ có mặt sang tư thế mới (nghiêng, dựng, trả về). to(p) → một tư thế hoặc dãy tư thế. */
  function move(list, to, { dur = 1.0, gap = 0.2, label } = {}) {
    if (!list.length) return;
    for (const p of list) {
      const cur = last(p);
      if (!cur) throw new Error(`[assembly] ${p.id} chưa có mặt mà đã di chuyển`);
      if (cur.t > T + 1e-6) throw new Error(`[assembly] ${p.id} còn đang chuyển động ở ${T.toFixed(2)}s`);
      const pts = [].concat(typeof to === 'function' ? to(p) : to);
      const w = pts.map((x) => x.w || 1);
      const sum = w.reduce((a, b) => a + b, 0);
      push(p, T, cur);
      let t = T;
      pts.forEach((ps, k) => {
        t += (dur * w[k]) / sum;
        push(p, t, ps);
      });
    }
    record(T, T + dur, label, list);
    T += dur + gap;
  }

  /** Chạy song song nhiều nhánh, mỗi nhánh bắt đầu cùng lúc; thời gian tiếp tục sau nhánh dài nhất. */
  function par(...fns) {
    const t0 = T;
    let end = T;
    for (const fn of fns) {
      T = t0;
      fn();
      end = Math.max(end, T);
    }
    T = end;
  }

  function step(index, build) {
    steps.push({ ...STEPS[index], index, t0: T, t1: T });
    build();
    steps[steps.length - 1].t1 = T;
    T += 0.6; // nghỉ một nhịp giữa hai bước
  }

  // --- 3. Các kiểu chuyển động ---
  const drop = (h) => () => [{ off: [0, h, 0] }];

  // Cột quân nằm chờ ngoài hiên: đầu cột quay ra ngoài, rãnh đầu cột nằm ngang để bẩy lùa vào
  const stagePose = (col) => ({
    off: [col.side * 1.5, 0.22 - col.pivot.y, 0],
    rot: [0, rad(90), -col.side * rad(90)],
    pivot: col.pivot,
  });
  // Dựng cột cái: kéo đứng dậy theo chiều dọc nhà, ngả về phía chưa có vì, rồi hạ chân lên chân đá
  const erectPath = (dir) => () => [
    { off: [0, 0.34, 0], rot: [dir * rad(62), 0, 0], w: 2.4 },
    { off: [0, 0.24, 0], rot: Z3, w: 1 },
  ];
  // Nghiêng cả bộ vì quanh chân cột theo chiều dọc nhà (góc dương = đầu cột ngả về +Z)
  const tiltVi = (vi, deg) => ({ off: Z3, rot: [rad(deg), 0, 0], pivot: new THREE.Vector3(0, 0.5, viZ[vi]) });

  // ---- MỘNG THẮT: khoảng tụt = chiều cao con chêm / nêm nằm ngay trên thân mộng ----
  const TENON_WEDGES = ['chem_xa_nach', 'chem_con_chong', 'chem_cot_tron', 'chem_nghe', 'nem_con_chong'];
  /** Cột (cột cái hoặc cột trốn) có lỗ mộng nhận đầu trong của con chồng / nghé. */
  function hostOf(m) {
    const xin = m.side < 0 ? m.box.max.x : m.box.min.x; // đầu có mộng quay vào lòng nhà
    return parts.find(
      (h) => (h.kind === 'cot_cai' || h.kind === 'cot_tron') && h.vi === m.vi &&
        xin > h.box.min.x - 0.03 && xin < h.box.max.x + 0.03 && m.y0 < h.y1 - 0.01 && m.y1 > h.y0 + 0.01
    );
  }
  /** Con chêm / nêm nằm ngay trên thân mộng của m trong cột host. */
  function wedgeOver(m, host) {
    return K(TENON_WEDGES, (w) => w.vi === m.vi && w.c.x > host.box.min.x - 0.03 && w.c.x < host.box.max.x + 0.03 &&
      w.y0 >= m.y0 && w.y0 <= m.y1 + 0.02).sort((a, b) => a.y0 - b.y0)[0];
  }
  for (const m of K(['con_chong', 'nghe'])) {
    m.host = hostOf(m);
    m.wedge = m.host ? wedgeOver(m, m.host) : null;
    // lỗ mộng không có chêm phía trên (hở lên đầu cột trốn): chỉ cần nhấc qua mép
    m.lift = m.wedge ? m.wedge.y1 - m.wedge.y0 : 0.06;
  }
  // đánh số lỗ mộng trên mỗi cột, từ dưới lên
  for (const h of K(['cot_cai', 'cot_tron'])) {
    K('con_chong', (m) => m.host === h).sort((a, b) => a.y0 - b.y0).forEach((m, i, arr) => {
      m.slotNo = i + 1;
      m.slotCount = arr.length;
    });
  }
  /** Đâm ngang vào chỗ cao nhất của lỗ mộng rồi hạ xuống cho gờ thắt khóa lại. */
  const insertHigh = (m) => [
    { off: [m.side * 0.34, m.lift, 0], w: 1.25 },
    { off: [0, m.lift, 0], w: 0.95 },
  ];
  // khoảng tụt của xà nách = chiều cao con chêm trên xà nách
  const liftXaNach = (vi, s) => {
    const w = K('chem_xa_nach', (x) => x.vi === vi && x.side === s)[0];
    return w ? w.y1 - w.y0 : 0.074;
  };
  // khoảng tụt của xà dọc = chiều cao con nêm cùng tầng; tầng 4 và xà hồi không có nêm thì gờ thắt cùng cỡ với tầng khác
  const nemHeight = (kind, pred) => {
    const n = K(kind, pred)[0];
    return n ? n.y1 - n.y0 : null;
  };
  function liftXaDoc(p) {
    if (p.kind === 'xa_doc_quan') return nemHeight('nem_xa_doc_quan') ?? 0.115;
    return nemHeight('nem_xa_doc_cai', (n) => n.info.level === p.info.level) ?? nemHeight('nem_xa_doc_cai') ?? 0.14;
  }

  // ---- CHÊM, NÊM: chèn ngang theo hướng đo lúc nhập mô hình ----
  function wedgeIn(w) {
    const dir = w.slide || [w.side || 1, 0];
    const d = (w.slideTravel || 0.24) + 0.14;
    return [{ off: [dir[0] * d, 0, dir[1] * d] }];
  }
  /** Cấu kiện nằm ngay dưới con chêm (thân mộng mà nó chèn lên). */
  function baseOf(w) {
    const x = w.c.x, y = w.y0 - 0.012, z = w.c.z;
    return parts.filter((p) => !isWedge(p) && !isPin(p) && !isColumn(p) && p.vi === w.vi &&
      x > p.box.min.x - 0.004 && x < p.box.max.x + 0.004 && z > p.box.min.z - 0.004 && z < p.box.max.z + 0.004 &&
      y > p.y0 && y < p.y1 + 0.004).sort((a, b) => b.y0 - a.y0)[0];
  }

  // ---- ĐINH GỖ của đấu: cùng tên với đấu, thêm chữ "Đinh" ở đầu ----
  for (const d of parts) {
    if (!d.kind.startsWith('dinh_dau')) continue;
    d.mate = byId.get(d.id.replace('Đinh đấu', 'Đấu'));
    // đấu có lỗ thông từ trên xuống → cắm đinh sau khi đặt đấu; lỗ kín → đặt đinh trước
    d.pinFirst = !!(d.mate && d.pinBlind && d.pinBlind.includes(d.mate.id));
  }

  // ---- Thứ tự chồng từ dưới lên ----
  const bin = (y) => Math.round(y / 0.005) * 0.005; // gộp sai khác vài mm giữa hai nửa trái – phải của mô hình
  function stackKey(p) {
    if (isWedge(p)) {
      // chêm chèn ngay sau khi cấu kiện bên dưới nó đã hạ xuống
      const b = baseOf(p);
      return b ? stackKey(b) + 0.0004 : bin(p.y0);
    }
    if (p.mate) return stackKey(p.mate) + (p.pinFirst ? -0.0005 : 0.0002);
    if (p.host && p.host.kind === 'cot_tron') return Math.max(bin(p.y0), bin(p.host.y0) + 0.001); // sau cột có lỗ mộng của nó
    return bin(p.y0);
  }
  const RANK = (p) => (isPin(p) ? (p.pinFirst ? 0 : 2) : p.kind.startsWith('dau') && p.kind !== 'dau_du' && p.kind !== 'dau_thu' ? 1 : isWedge(p) ? 3 : 4);
  const LABELS = {
    van_dong: 'Ván dong — đứng trên lưng bẩy',
    dau_ba: 'Đấu ba — cưỡi lên ván dong / lưng đầu dư, đỡ hoành diềm',
    dau_dau_cot_quan: 'Đấu đầu cột quân',
    dau_dau_cot_cai: 'Đấu đầu cột cái — cưỡi lên lưng đầu dư',
    dau: 'Đấu kê',
    dau_ranh: 'Đấu có rãnh',
    dau_om_cot: 'Đấu ôm cột — lưỡi đấu lùa ngang vào rãnh đầu cột',
    xa_nghe: 'Xà nghé — thả từ đỉnh cột xuống rãnh',
    dau_du: 'Đầu dư — thả từ đỉnh cột xuống rãnh',
    cot_tron: 'Cột trốn — đứng trên đấu',
    ruong_bung: 'Rường bụng — hạ lên đầu hai cột trốn trong',
    chem_xa_nach: 'Chêm trên xà nách — chèn ngang từ mặt ngoài cột cái',
    chem_con_chong: 'Chêm trên con chồng — chèn ngang từ mặt ngoài cột cái',
    chem_cot_tron: 'Chêm giữa hai con chồng — chèn ngang từ mặt ngoài cột trốn',
    chem_nghe: 'Chêm trên nghé — chèn ngang từ mặt ngoài cột cái',
    nem_con_chong: 'Nêm trên con chồng trên cùng — chèn ngang trước khi guốc che mất lối vào',
    dau_thu: 'Đầu thú — dép của thượng lương',
    doi_canh: 'Đôi cánh — lùa ngang vào rãnh đầu thú',
  };
  function motionOf(p) {
    const k = p.kind;
    if ((k === 'con_chong' || k === 'nghe') && p.host) return insertHigh(p);
    if (isWedge(p)) return wedgeIn(p);
    if (k === 'xa_nghe' || k === 'dau_du') return [{ off: [0, colTop - p.y0 + 0.1, 0] }];
    if (k === 'dau_om_cot') {
      // chiếc ở mặt ngoài cột lùa từ ngoài vào, chiếc ở mặt trong lùa từ trong ra
      const col = one('cot_cai', p.vi, p.side);
      const outer = Math.abs(p.c.x) > Math.abs(col.c.x);
      return [{ off: [(outer ? 1 : -1) * p.side * 0.45, 0, 0] }];
    }
    if (k === 'doi_canh') return [{ off: [p.side * 0.42, 0, 0] }];
    if (isPin(p)) return [{ off: [0, 0.22, 0] }];
    if (k === 'cot_tron' || k === 'ruong_bung' || k === 'dau_thu') return [{ off: [0, 0.55, 0] }];
    if (k === 'van_dong') return [{ off: [0, 0.4, 0] }];
    return [{ off: [0, 0.36, 0] }];
  }
  const cmTxt = (m) => (m * 100).toFixed(1).replace('.', ',').replace(',0', '');
  function labelOf(p) {
    if (p.kind === 'con_chong') {
      const name = `Con chồng ${(p.info.label.match(/L\d+/) || [''])[0]}`.trim();
      // con chồng ngắn trên đầu câu đầu không có mộng vào cột nào
      if (!p.host) return `${name} — đặt lên đầu câu đầu, trên đỉnh cột cái`;
      const col = p.host.kind === 'cot_cai' ? 'cột cái' : 'cột trốn';
      const slot = p.slotCount > 1 ? `lỗ mộng ${p.slotNo} của ${col}` : `lỗ mộng ${col}`;
      // lỗ mộng trên cùng của cột trốn hở lên đầu cột, thân mộng thẳng, không có chêm
      if (!p.wedge) return `${name} — đâm vào chỗ cao nhất của ${slot}, rồi hạ xuống hết lỗ mộng`;
      return `${name} — đâm vào chỗ cao nhất của ${slot}, rồi hạ xuống ${cmTxt(p.lift)} cm khớp mộng thắt`;
    }
    if (p.kind === 'nghe') return `Nghé — lùa ngang vào chỗ cao nhất của lỗ mộng, rồi hạ xuống ${cmTxt(p.lift)} cm khớp mộng thắt`;
    if (p.mate) return p.pinFirst ? 'Đinh gỗ — đấu không có lỗ thông: đặt đinh trước rồi mới đặt đấu' : 'Đinh gỗ — cắm từ trên xuống sau khi đặt đấu';
    return LABELS[p.kind] || p.info.label;
  }
  /** Đặt một nhóm cấu kiện theo từng lớp từ dưới lên, cả sáu bộ vì cùng lúc. */
  function stack(list) {
    const items = list.map((p) => ({ p, key: stackKey(p), rank: RANK(p) })).sort((a, b) => a.key - b.key || a.rank - b.rank || fromMiddle(a.p, b.p));
    let i = 0;
    while (i < items.length) {
      const head = items[i];
      const group = [];
      // một lớp = cùng loại, cùng thứ tự chồng
      while (i < items.length && items[i].p.kind === head.p.kind && Math.abs(items[i].key - head.key) < 1e-6 && !!items[i].p.pinFirst === !!head.p.pinFirst) group.push(items[i++].p);
      const small = isPin(head.p);
      const tenon = (head.p.kind === 'con_chong' || head.p.kind === 'nghe') && head.p.host;
      enter(group.sort(fromMiddle), motionOf, {
        dur: small ? 0.45 : tenon ? 1.7 : isWedge(head.p) ? 0.8 : 0.85,
        stagger: Math.min(0.05, 0.5 / group.length),
        gap: small ? 0.05 : 0.14,
        label: labelOf(head.p),
      });
    }
  }

  // --- 4. Kịch bản ---
  const placed = Object.fromEntries(VI_ORDER.map((v) => [v, []])); // cấu kiện của từng vì đã dựng (để nghiêng cả vì)
  const useVanDongEarly = opt.vanDong === 'cung_bay';
  const vanDongOf = (col) => K('van_dong', (v) => v.vi === col.vi && v.side === col.side)[0];
  const sideName = (s) => (s < 0 ? 'trái' : 'phải');

  // ---- Bước 1: chân tảng
  step(0, () => {
    enter(K('da_cai').sort(fromMiddle), drop(0.5), { dur: 0.8, stagger: 0.1, label: 'Chân đá cột cái — đặt theo lưới cột, gian giữa trước' });
    enter(K('da_quan').sort(fromMiddle), drop(0.5), { dur: 0.8, stagger: 0.1, label: 'Trụ đá cột hiên — cách tim cột cái 1,75 m' });
  });

  // ---- Bước 2: bẩy vào cột quân (cả 12 cột)
  step(1, () => {
    const cols = K('cot_quan').sort(fromMiddle);
    enter(cols, (c) => [{ ...stagePose(c), off: [c.side * 2.3, 0.22 - c.pivot.y, 0] }], {
      end: stagePose, dur: 0.9, stagger: 0.07, label: 'Cột quân đặt nằm ngoài hiên, rãnh đầu cột quay ngang',
    });
    const bays = cols.map((c) => one('bay', c.vi, c.side));
    const colOf = (b) => one('cot_quan', b.vi, b.side);
    enter(bays, (b) => [{ ...stagePose(colOf(b)), loc: [0, 1.45, 0] }], {
      end: (b) => stagePose(colOf(b)), dur: 1.7, stagger: 0.09, label: 'Bẩy lùa từ đầu cột vào hết rãnh',
    });
    if (useVanDongEarly) {
      enter(cols.map(vanDongOf), (v) => [{ ...stagePose(colOf(v)), loc: [0, 0.5, 0] }], {
        end: (v) => stagePose(colOf(v)), dur: 1.0, stagger: 0.06, label: 'Ván dong đặt lên lưng bẩy',
      });
    }
  });

  // ---- Ba thao tác của một nửa vì
  function erectCotCai(vi, s, speed = 1) {
    const cc = one('cot_cai', vi, s);
    enter([cc], erectPath(Math.sign(viZ[vi]) || 1), { dur: 2.6 / speed, gap: 0.2, label: `Dựng cột cái ${sideName(s)} — ${VI_LABEL[vi]}` });
    placed[vi].push(cc);
  }
  function erectCotQuan(vi, s, speed = 1) {
    const col = one('cot_quan', vi, s);
    const group = [col, one('bay', vi, s)];
    if (useVanDongEarly) group.push(vanDongOf(col));
    // dựng đứng trên tim trụ đá (chân cột cách mặt đá 28 cm) rồi hạ xuống
    move(group, [{ off: [0, 0.28, 0], rot: Z3, pivot: col.pivot, w: 2.6 }, { ...REST, w: 1 }], {
      dur: 2.9 / speed, gap: 0.2, label: `Dựng cột quân ${sideName(s)} đã có bẩy — ${VI_LABEL[vi]}`,
    });
    placed[vi].push(...group);
  }
  function fitXaNach(vi, s, speed = 1) {
    const cc = one('cot_cai', vi, s);
    const xn = one('xa_nach', vi, s);
    const lip = liftXaNach(vi, s); // chiều cao gờ thắt
    // đầu cột ngả vào lòng nhà 6,5°: ở cao độ xà nách mặt cột lùi 36 cm, đủ cho thân mộng 24 cm
    move([cc], { rot: [0, 0, s * rad(6.5)] }, { dur: 0.9 / speed, gap: 0.1, label: 'Nghiêng cột cái ra để mở lối cho mộng xà nách' });
    if (opt.vanDong === 'truoc_xa_nach') {
      const vd = vanDongOf(one('cot_quan', vi, s));
      enter([vd], drop(0.4), { dur: 0.9 / speed, gap: 0.1, label: 'Ván dong đặt lên lưng bẩy' });
      placed[vi].push(vd);
    }
    // Xà nách hạ xuống TRONG LÚC cột cái dựng dần lên: cột đứng thẳng đúng lúc thân mộng xuống tới
    // chỗ cao nhất của lỗ mộng, rồi xà tụt nốt xuống ôm gờ thắt.
    const close = 2.3 / speed, settle = 0.55 / speed;
    par(
      () => enter([xn], () => [{ off: [0, 0.95, 0], w: close }, { off: [0, lip, 0], w: settle }], {
        dur: close + settle, gap: 0.2, label: 'Xà nách hạ xuống đầu cột quân trong lúc cột cái dựng dần lên, rồi tụt xuống khớp mộng thắt',
      }),
      () => move([cc], REST, { dur: close, gap: 0 })
    );
    placed[vi].push(xn);
  }
  const halfFrame = (vi, s, speed) => {
    erectCotCai(vi, s, speed);
    erectCotQuan(vi, s, speed);
    fitXaNach(vi, s, speed);
  };

  const [V1, V2, ...V_REST] = VI_FROM_MIDDLE; // V1, V2 = hai vì gian giữa
  step(2, () => erectCotCai(V1, -1));
  step(3, () => erectCotQuan(V1, -1));
  step(4, () => fitXaNach(V1, -1));
  step(5, () => halfFrame(V1, 1, 1.15));

  // ---- Chồng đấu ôm cột – nghé – xà nghé – đầu dư trong rãnh đầu cột cái
  const headKinds = ['dau_om_cot', 'nghe', 'xa_nghe', 'dau_du', 'chem_nghe'];
  const isHeadDau = (p) => (p.kind === 'dau_ranh' || p.kind === 'dinh_dau_ranh') && p.c.y > 6.2 && p.c.y < 7.4;
  function headStack(tiltsWithFrame) {
    const list = [...K(headKinds), ...parts.filter(isHeadDau)];
    stack(list);
    // nếu lắp trước xà dọc thì chồng này phải nghiêng theo bộ vì ở bước 8
    if (tiltsWithFrame) for (const p of list) placed[p.vi].push(p);
  }

  step(6, () => {
    par(() => halfFrame(V2, -1, 1.25), () => halfFrame(V2, 1, 1.25));
    // các vì còn lại: hai vì đối xứng qua tim nhà dựng cùng lúc
    for (let i = 0; i < V_REST.length; i += 2) {
      const pair = V_REST.slice(i, i + 2);
      par(...pair.flatMap((v) => [() => halfFrame(v, -1, 1.6), () => halfFrame(v, 1, 1.6)]));
    }
    if (opt.dauCot === 'truoc_xa_doc') headStack(true);
  });

  // ---- Bước 8: xà dọc
  step(7, () => {
    const xaOf = (g) => K(['xa_doc_cai', 'xa_doc_quan'], (p) => p.gian === g).sort((a, b) => a.y0 - b.y0 || a.c.x - b.c.x);
    const gianOf = (a, b) => Number(Object.keys(GIAN_BETWEEN).find((g) => GIAN_BETWEEN[g].includes(a) && GIAN_BETWEEN[g].includes(b)));
    const high = (p) => ({ off: [0, liftXaDoc(p), 0] }); // thân mộng ở chỗ cao nhất của lỗ mộng
    const SETTLE = 'Xà dọc từ từ tụt xuống khớp mộng thắt';

    // Gian giữa: cả hai vì nghiêng ra 5,5° (ở cao độ xà tầng 1 mặt cột lùi 24 cm, thân mộng dài 18 cm)
    const g0 = gianOf(V1, V2);
    par(
      () => move(placed[V1], tiltVi(V1, 5.5 * Math.sign(viZ[V1])), { dur: 1.2, label: 'Nghiêng hai bộ vì gian giữa sang hai bên' }),
      () => move(placed[V2], tiltVi(V2, 5.5 * Math.sign(viZ[V2])), { dur: 1.2 })
    );
    enter(xaOf(g0), (p) => [{ off: [0, 0.9 + liftXaDoc(p), 0] }], {
      end: high, dur: 1.5, stagger: 0.14, label: 'Thả xà dọc gian giữa xuống ngang chỗ cao nhất của lỗ mộng',
    });
    par(
      () => move(placed[V1], REST, { dur: 1.4, label: 'Dựng hai bộ vì lên khớp với xà dọc' }),
      () => move(placed[V2], REST, { dur: 1.4 })
    );
    move(xaOf(g0), REST, { dur: 1.3, label: SETTLE });

    // Các gian bên: vì trong đã cứng, chỉ vì ngoài nghiêng 10°; xà tra mộng vào vì trong trước
    for (let i = 0; i < V_REST.length; i += 2) {
      const pair = V_REST.slice(i, i + 2);
      par(
        ...pair.map((v) => () => {
          const dir = Math.sign(viZ[v]);
          const inner = VI_ORDER[VI_ORDER.indexOf(v) + dir]; // vì kề phía tim nhà (VI_ORDER xếp từ +Z sang −Z)
          const g = gianOf(v, inner);
          move(placed[v], tiltVi(v, 10 * dir), { dur: 1.3, label: `Nghiêng ${VI_LABEL[v]} ra phía hồi` });
          enter(xaOf(g), (p) => [{ off: [0, 0.9 + liftXaDoc(p), dir * 0.22], w: 1.4 }, { off: [0, liftXaDoc(p), dir * 0.22], w: 0.8 }], {
            end: high, dur: 2.0, stagger: 0.1, label: `Thả xà dọc gian ${g} xuống ngang chỗ cao nhất của lỗ mộng, tra mộng vào vì phía trong`,
          });
          move(placed[v], REST, { dur: 1.5, label: `Dựng ${VI_LABEL[v]} lên khớp với xà dọc` });
          move(xaOf(g), REST, { dur: 1.3, label: SETTLE });
        })
      );
    }

    const hoi = K('xa_hoi').sort(byHeight);
    enter(hoi, (p) => [{ off: [0, liftXaDoc(p), Math.sign(p.c.z) * 0.6] }], {
      end: high, dur: 1.2, stagger: 0.06, label: 'Xà hồi — tra từ ngoài vào chỗ cao nhất của lỗ mộng ở cột cái hai vì hồi',
    });
    move(hoi, REST, { dur: 1.0, label: 'Xà hồi tụt xuống khớp mộng thắt' });
  });

  // ---- Bước 9: (chồng nghé – đầu dư) rồi đấu đầu cột cái
  step(8, () => {
    if (opt.dauCot !== 'truoc_xa_doc') headStack(false);
    stack(K(['dinh_dau_dau_cot_cai', 'dau_dau_cot_cai']));
  });

  // ---- Bước 10: câu đầu
  step(9, () => {
    enter(K('cau_dau').sort(fromMiddle), drop(1.25), { dur: 2.2, stagger: 0.55, label: 'Câu đầu — hạ lên hai đấu đầu cột cái' });
  });

  function placeNgheKe() {
    enter(K('nghe_ke').sort(byHeight), drop(0.35), { dur: 0.8, stagger: 0.04, label: 'Nghé kê — gối của tàu mái ở mũi bẩy và mũi đầu dư' });
  }

  // ---- Bước 11: đấu, con chồng, trụ trốn từ dưới lên
  step(10, () => {
    const kinds = ['dau_ba', 'dinh_dau_ba', 'dau_dau_cot_quan', 'dinh_dau_dau_cot_quan', 'dau', 'dinh_dau', 'con_chong', 'cot_tron', 'ruong_bung', 'chem_xa_nach', 'chem_con_chong', 'chem_cot_tron'];
    if (opt.vanDong === 'buoc_11') kinds.push('van_dong');
    if (opt.nemConChong === 'sau_con_chong') kinds.push('nem_con_chong');
    if (opt.ngheKe === 'buoc_11') placeNgheKe();
    const upperDau = (p) => (p.kind === 'dau_ranh' || p.kind === 'dinh_dau_ranh') && !isHeadDau(p);
    stack([...K(kinds), ...parts.filter(upperDau)]);
  });

  // ---- Bước 12: dép hoành (guốc), đầu thú
  step(11, () => {
    if (opt.ngheKe === 'buoc_12') placeNgheKe();
    enter(K('guoc').sort(byHeight), drop(0.4), { dur: 0.8, stagger: 0.028, label: 'Guốc (dép hoành) — đặt lên đầu con chồng, từ dưới lên' });
    enter(K('dau_thu').sort(fromMiddle), motionOf, { dur: 1.1, stagger: 0.12, label: LABELS.dau_thu });
    enter(K('doi_canh').sort(fromMiddle), motionOf, { dur: 0.9, stagger: 0.05, label: LABELS.doi_canh });
  });

  /**
   * Xếp các thanh nối tiếp nhau dọc nhà theo đúng mối nối áp đo trên mô hình:
   * thanh có đầu "nằm dưới" phải đặt trước thanh có đầu "úp lên" nó.
   */
  function lapOrder(list) {
    const row = [...list].sort((a, b) => a.c.z - b.c.z);
    const before = row.map(() => []);
    const indeg = row.map(() => 0);
    for (let i = 0; i + 1 < row.length; i++) {
      const a = row[i], b = row[i + 1];
      if (!a.lap || !b.lap) continue;
      if (a.lap[1] === -1 && b.lap[0] === 1) { before[i].push(i + 1); indeg[i + 1]++; }
      else if (a.lap[1] === 1 && b.lap[0] === -1) { before[i + 1].push(i); indeg[i]++; }
    }
    const out = [];
    const ready = row.map((_, i) => i).filter((i) => !indeg[i]);
    while (ready.length) {
      ready.sort((i, j) => fromMiddle(row[i], row[j]));
      const i = ready.shift();
      out.push(row[i]);
      for (const j of before[i]) if (--indeg[j] === 0) ready.push(j);
    }
    if (out.length !== row.length) throw new Error('[assembly] mối nối áp tạo thành vòng kín');
    return out;
  }

  // ---- Bước 13: hoành, xà thế hoành, thượng lương, chốt
  step(12, () => {
    const rows = new Map();
    for (const p of K(['hoanh', 'hoanh_dau_cot'])) {
      const key = `${p.info.tier || (p.c.y > 6 ? 'tren' : 'duoi')}|${p.info.row}`;
      if (!rows.has(key)) rows.set(key, []);
      rows.get(key).push(p);
    }
    const ordered = [...rows.values()].sort((a, b) => a[0].y0 - b[0].y0);
    const rowName = (p) => {
      const tier = p.c.y > 6 ? 'mái trên' : 'mái dưới';
      if (p.kind === 'hoanh_dau_cot') return `Xà thế hoành trên đầu cột ${p.info.row === 'dau_cot_quan' ? 'quân' : 'cái'}`;
      return p.info.row === 'diem' ? `Hoành diềm ${tier} — vào lòng đấu ba, thanh nằm dưới mối nối đặt trước` : `Hoành ${tier}, hàng ${p.info.row.split('_')[1]} — vào lòng guốc, thanh nằm dưới mối nối đặt trước`;
    };
    for (const row of ordered) {
      // hai mái đặt cùng lúc; trong mỗi mái các thanh nối nhau bằng mộng áp nên đặt lần lượt, thanh nằm dưới trước
      const bySide = [-1, 1].map((sd) => lapOrder(row.filter((p) => p.side === sd))).filter((l) => l.length);
      par(...bySide.map((l) => () => enter(l, drop(0.5), { dur: 0.8, stagger: 0.3, gap: 0.12, label: rowName(row[0]) })));
    }
    enter(K('chot_hoanh').sort(byHeight), drop(0.45), { dur: 0.7, stagger: 0.012, label: 'Chốt hoành — đóng từ lưng hoành xuống, xuyên qua mối nối và guốc' });
    enter(lapOrder(K('thuong_luong')), drop(0.9), { dur: 1.7, stagger: 0.75, label: 'Thượng lương — hạ lên đầu thú, lần lượt theo mối nối áp' });
    enter(K('chot_thuong_luong').sort(fromMiddle), drop(0.5), { dur: 0.8, stagger: 0.08, label: 'Chốt thượng lương' });
  });

  // ---- Bước 14: tàu mái, lá mái, then co, chốt
  /** Tàu mái / lá mái: gian giữa đặt trước; gian bên đặt xuống lệch ra phía hồi rồi trượt dọc nhà vào khớp nối. */
  function eaveBoards(kind, name) {
    const all = K(kind);
    const rings = [...new Set(all.map((p) => Math.round(Math.abs(p.c.z))))].sort((a, b) => a - b); // 0 = gian giữa
    const ringOf = (p) => rings.indexOf(Math.round(Math.abs(p.c.z)));
    const SLIDE = 0.28; // lưỡi mộng dài 20 cm
    rings.forEach((_, r) => {
      const list = all.filter((p) => ringOf(p) === r).sort(byHeight);
      if (r === 0) {
        enter(list, drop(0.6), { dur: 1.2, stagger: 0.12, label: `${name} gian giữa — đặt trước` });
      } else {
        enter(list, (p) => {
          const dz = Math.sign(p.c.z) * SLIDE;
          return [{ off: [0, 0.6, dz], w: 1.2 }, { off: [0, 0, dz], w: 0.9 }];
        }, { dur: 1.9, stagger: 0.08, label: `${name} gian ${r === 1 ? 'kề gian giữa' : 'hồi'} — đặt xuống rồi trượt dọc nhà vào khớp nối` });
      }
    });
  }
  step(13, () => {
    if (opt.ngheKe === 'buoc_14') placeNgheKe();
    eaveBoards('tau_mai', 'Tàu mái');
    eaveBoards('la_tau', 'Lá mái');
    enter(K('dinh_nghe_ke').sort(byHeight), drop(0.25), { dur: 0.5, stagger: 0.03, gap: 0.15, label: 'Đinh nghé kê — cắm từ mặt lá mái xuống nghé kê, đúng chỗ nối' });
    // then co đi dọc thân của nó, từ ngoài diềm chếch lên vào trong
    enter(K('then_co').sort(byHeight), (p) => {
      const a = p.axis || [-p.side * 0.95, 0.3];
      const len = Math.hypot(p.box.max.x - p.box.min.x, p.y1 - p.y0);
      return [{ off: [-a[0] * len * 0.85, -a[1] * len * 0.85, 0] }];
    }, { dur: 1.6, stagger: 0.05, label: 'Then co — xỏ từ ngoài tàu mái vào trong' });
    enter(K('khoa_then_co').sort(byHeight), () => [{ off: [0, 0, 0.36] }], { dur: 0.7, stagger: 0.03, label: 'Chốt khóa then co' });
  });

  // ---- Bước 15: hoành gộp chân rui (trước là bước 17)
  step(14, () => {
    enter(K('hoanh_gop').sort(fromMiddle), drop(0.4), { dur: 1.1, stagger: 0.12, label: 'Hoành gộp chân rui — đặt lên lưng tàu mái mái dưới' });
    enter(K('dinh_hoanh_gop').sort(fromMiddle), (p) => {
      const a = p.axis || [0, 1];
      return [{ off: [a[0] * 0.25, a[1] * 0.25, 0] }];
    }, { dur: 0.6, stagger: 0.02, label: 'Đinh gỗ ghim hoành gộp xuống tàu mái' });
  });

  // ---- Bước 16: rui và đinh rui
  // pháp tuyến mặt mái suy từ hướng thân rui
  const roofNormal = (p) => {
    const a = p.axis || [-p.side * 0.82, 0.57];
    return a[0] > 0 ? [-a[1], a[0]] : [a[1], -a[0]];
  };
  const alongNormal = (d) => (p) => {
    const n = roofNormal(p);
    return [{ off: [n[0] * d, n[1] * d, 0] }];
  };
  step(15, () => {
    const order = (a, b) => Math.abs(a.c.z) - Math.abs(b.c.z) || a.y0 - b.y0 || a.c.x - b.c.x;
    enter(K('rui').sort(order), alongNormal(0.6), { dur: 1.0, stagger: 0.012, label: 'Rui — rải trên lưng hoành, chân rui mái dưới tì vào hoành gộp' });
    enter(K('dinh_rui').sort(order), alongNormal(0.35), { dur: 0.7, stagger: 0.008, label: 'Đinh rui — đóng tại mỗi hoành' });
  });

  // ---- Bước 17: mè
  step(16, () => {
    enter(K('me').sort(byHeight), drop(0.45), { dur: 0.9, stagger: 0.028, label: 'Mè — đặt trên lưng rui, từ diềm lên nóc' });
  });

  // ---- Bước 18: chèn nêm (đều theo chiều ngang), hoàn thành
  step(17, () => {
    enter(K(['nem_xa_doc_cai', 'nem_xa_doc_quan']).sort(byHeight), wedgeIn, { dur: 0.9, stagger: 0.02, label: 'Nêm xà dọc — chèn ngang vào khoảng lỗ mộng hở phía trên thân mộng' });
    if (opt.nemConChong !== 'sau_con_chong') {
      enter(K('nem_con_chong').sort(fromMiddle), wedgeIn, { dur: 0.9, stagger: 0.06, label: 'Nêm trên con chồng trên cùng — chèn ngang từ mặt ngoài cột cái' });
    }
    // Cấu kiện chưa nhận diện được (nếu tệp gốc đổi tên): vẫn cho vào sau cùng, không bỏ sót
    const rest = parts.filter((p) => !p.track.length);
    if (rest.length) {
      console.warn('[assembly] Chưa có trong quy trình:', rest.map((p) => p.id));
      enter(rest.sort(byHeight), drop(0.5), { dur: 1.0, stagger: 0.02, label: 'Cấu kiện khác' });
    }
    T += 1.6;
  });

  const duration = steps[steps.length - 1].t1 + 0.4;
  for (const p of parts) if (!isRest(last(p))) throw new Error(`[assembly] ${p.id} không về vị trí lắp khít`);

  // --- 5. Nội suy và đặt tư thế ---
  const q = new THREE.Quaternion();
  const e = new THREE.Euler(0, 0, 0, 'ZYX');
  const v = new THREE.Vector3();
  const out = { off: [0, 0, 0], loc: [0, 0, 0], rot: [0, 0, 0], pivot: null, moving: false };
  const same = (a, b) => [0, 1, 2].every((i) => a.off[i] === b.off[i] && a.loc[i] === b.loc[i] && a.rot[i] === b.rot[i]);

  function sample(track, t) {
    const end = track[track.length - 1];
    let a = end, b = end, u = 1;
    if (t < end.t) {
      for (let i = 0; i < track.length - 1; i++) {
        if (t >= track[i].t && t <= track[i + 1].t) {
          a = track[i];
          b = track[i + 1];
          const span = b.t - a.t;
          u = span > 1e-6 ? easeInOut((t - a.t) / span) : 1;
          break;
        }
      }
    }
    for (let i = 0; i < 3; i++) {
      out.off[i] = a.off[i] + (b.off[i] - a.off[i]) * u;
      out.loc[i] = a.loc[i] + (b.loc[i] - a.loc[i]) * u;
      out.rot[i] = a.rot[i] + (b.rot[i] - a.rot[i]) * u;
    }
    // đang xoay dở thì giữ tâm xoay của tư thế đang xoay
    out.pivot = a.rot[0] || a.rot[1] || a.rot[2] ? a.pivot : b.pivot;
    out.moving = a !== b && !same(a, b);
    return out;
  }

  /** Đặt toàn bộ cấu kiện về trạng thái tại thời điểm t (giây). */
  function pose(t) {
    const moving = [];
    let placedCount = 0;
    for (const p of parts) {
      const m = p.mesh;
      if (!p.track.length || t < p.track[0].t) {
        m.visible = false;
        continue;
      }
      placedCount++;
      m.visible = m.userData.visWanted !== false;
      const s = sample(p.track, t);
      if (s.rot[0] || s.rot[1] || s.rot[2]) {
        e.set(s.rot[0], s.rot[1], s.rot[2], 'ZYX');
        q.setFromEuler(e);
        const pv = s.pivot;
        v.set(p.base.x + s.loc[0] - pv.x, p.base.y + s.loc[1] - pv.y, p.base.z + s.loc[2] - pv.z).applyQuaternion(q);
        m.quaternion.copy(q);
        m.position.set(pv.x + v.x + s.off[0], pv.y + v.y + s.off[1], pv.z + v.z + s.off[2]);
      } else {
        m.quaternion.identity();
        m.position.set(p.base.x + s.loc[0] + s.off[0], p.base.y + s.loc[1] + s.off[1], p.base.z + s.loc[2] + s.off[2]);
      }
      if (s.moving) moving.push(m);
    }
    return { moving, placed: placedCount };
  }

  /** Trả mọi cấu kiện về vị trí lắp khít (thoát chế độ lắp dựng). */
  function reset() {
    for (const p of parts) {
      p.mesh.quaternion.identity();
      p.mesh.position.copy(p.base);
      p.mesh.visible = p.mesh.userData.visWanted !== false;
    }
  }

  function stepIndexAt(t) {
    let idx = 0;
    for (let i = 0; i < steps.length; i++) if (t >= steps[i].t0 - 1e-6) idx = i;
    return idx;
  }

  function actionAt(t) {
    let cur = null;
    for (const a of actions) if (a.label && t >= a.t0 - 1e-6 && (!cur || a.t0 >= cur.t0)) cur = a;
    return cur;
  }

  return { steps, actions, parts, duration, pose, reset, stepIndexAt, actionAt, total: parts.length, options: opt };
}
