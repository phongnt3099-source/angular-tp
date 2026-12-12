---
trigger: always_on
---

# Quy chuẩn thiết kế & Tự kiểm tra giao diện (UI Self-Review)
Stack: Angular + ASP.NET Zero + PrimeNG + Bootstrap

## 0. Nguyên tắc gốc: TÁI SỬ DỤNG TRƯỚC, VIẾT MỚI SAU
Thứ tự ưu tiên khi cần style bất kỳ thành phần nào:
1. **Class/utility có sẵn của Bootstrap** (`d-flex`, `align-items-center`, `gap-2`, `p-*`, `m-*`, `text-*`...).
2. **Component + prop có sẵn của PrimeNG** (`p-button [icon]`, `p-inputgroup`, `p-input-icon-left`, `p-table`, `p-tag`, `p-dropdown`...).
3. **Class/utility định nghĩa trong `angular/src/styles.css`** (và các file được `@import` từ đó).
4. **PrimeNG theme tokens** (`var(--p-primary-color)`, `var(--p-content-border-radius)`, `var(--p-form-field-padding-x)`...).
5. **SCSS scoped của component** — chỉ khi 1–4 không đáp ứng được yêu cầu đặc thù của màn hình.

> Tuyệt đối KHÔNG tạo mới biến màu / font-size / border-radius / spacing nếu `styles.css` hoặc theme PrimeNG đã có giá trị tương đương.

## 1. Bắt buộc đọc `angular/src/styles.css` trước khi code UI
Trước khi tạo/sửa bất kỳ component UI nào:
- Mở `angular/src/styles.css` (và các file nó `@import` / `@use`) để nắm:
  - Hệ thống class layout, card, form-group, button, table đang dùng chung.
  - Biến CSS/SCSS màu sắc, `font-size`, `border-radius`, `padding`/`margin`.
  - Các override đang áp cho PrimeNG / Bootstrap.
- Đọc thêm 1–2 component cùng module (`.html` + `.scss`/`.css`) để học pattern hiện có (cách đặt `p-button`, `p-table`, `form-group`...).
- Nếu tìm thấy class/biến phù hợp → **tái sử dụng**, KHÔNG viết lại.
- Chỉ khi màn hình có đặc thù riêng (layout đặc biệt, chart, kanban, timeline...) mới được thêm SCSS scoped trong component đó.

## 2. Quy tắc chống dính Icon & Label (Bắt buộc)
- **Ưu tiên dùng component PrimeNG có sẵn icon:**
  - Nút: `<p-button icon="pi pi-xxx" label="...">` — KHÔNG tự ghép `<i>` + text.
  - Ô nhập có icon: dùng `p-inputgroup` hoặc `p-input-icon-left` / `p-input-icon-right`.
  - Dropdown/Datepicker có icon: dùng slot `icon` / `iconTemplate` của PrimeNG.
- **Khi phải tự ghép icon + text** (badge, tiêu đề card, span custom...):
  - Dùng Bootstrap: `class="d-inline-flex align-items-center gap-2"`.
  - Hoặc SCSS scoped: `display: inline-flex; align-items: center; gap: 6px;`.
  - KHÔNG dùng `margin-left/right` rời rạc để đẩy icon.
- **Icon trong ô input:** TUYỆT ĐỐI không `position: absolute` đè lên `input` nếu không có `padding-left/right >= 34px`. Bắt buộc dùng wrapper chuẩn: `p-inputgroup`, `p-input-icon-left`, hoặc flex container có border bao ngoài.
- **Căn chỉnh dọc:** icon (`i`, `svg`, `span`) và text phải cùng `line-height` / `align-items: center`, không lệch cao thấp.

## 3. Đồng bộ giao diện với dự án
- Không viết CSS inline rời rạc; không đổi sang bảng màu mới.
- Không hard-code mã màu — dùng biến trong `styles.css` hoặc token `var(--p-*)`.
- Class đặc thù màn hình → đặt trong SCSS của component (view encapsulation mặc định), KHÔNG nhồi vào `styles.css` global.
- Nếu buộc phải thêm global (theme override PrimeNG chẳng hạn) → đặt đúng block trong `styles.css` và ghi chú lý do.

## 4. Quy trình tự Review qua Playwright MCP
Áp dụng khi thay đổi có ảnh hưởng giao diện (component HTML/SCSS/theme). Bỏ qua nếu thay đổi thuần API/service/migration không render UI.
1. `browser_navigate` mở URL trên `http://localhost:4200`.
   - Nếu bị redirect về `/account/login`: dừng lại, thông báo người dùng tự đăng nhập trên cửa sổ Chromium đang mở (đã cấu hình `--user-data-dir` giữ phiên) rồi mới tiếp tục.
2. `browser_take_screenshot` sau khi dữ liệu tải xong.
3. Phân tích ảnh:
   - Soi từng cụm `icon + label`, tiêu đề card, nút thao tác, badge trạng thái, input/dropdown/datepicker.
   - Kiểm tra chữ dính icon, tràn khung, rớt dòng bất thường, lệch hàng giữa các cột.
   - Đối chiếu nhanh với màn hình tương tự đã có để đảm bảo đồng bộ tông.
4. Nếu phát hiện lỗi → sửa trực tiếp HTML/SCSS (ưu tiên giải pháp ở mục 0) → chụp lại ảnh xác nhận → mới kết thúc lượt trả lời.

## 5. Checklist "Definition of Done" (tự tick trước khi báo cáo)
- [ ] Đã đọc `angular/src/styles.css` + 1–2 component mẫu cùng module.
- [ ] Không tạo biến màu/font/radius/spacing mới nếu đã có sẵn.
- [ ] Icon + label dùng `p-button` / `p-inputgroup` / `d-inline-flex align-items-center gap-2`.
- [ ] Không có `position: absolute` đè input mà thiếu padding.
- [ ] SCSS mới chỉ nằm trong component scoped, không nhồi global.
- [ ] Đã chụp screenshot Playwright và soi lỗi thị giác.
- [ ] Giao diện đồng bộ tông với màn hình tương tự trong hệ thống.