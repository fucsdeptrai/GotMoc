# Danh sách vị trí ảnh trên website Gót Mộc

Điền đường dẫn hoặc link vào cột **Ảnh mới** khi cần thay. Có thể để ảnh trong `got-moc/data/` (ví dụ `data/anh-thay-the/`) rồi ghi tên tệp, hoặc chèn link ảnh trực tiếp vào bảng. Để trống những vị trí muốn giữ nguyên.

Đường dẫn ảnh hiện tại tính từ thư mục website `got-moc/dist/`. Mỗi dòng là một vị trí hiển thị. Nếu hai dòng đang dùng chung một tệp, bạn vẫn có thể chọn ảnh mới khác nhau cho từng dòng.

## Lịch sử cập nhật

### 30/11/2026 — Thay 4 ảnh sản phẩm bằng bản đã chỉnh

Nguồn: `data/[GÓT MỘC] Ảnh website /5 đôi nổi bật/Ảnh đã chỉnh/`

| Mẫu | Tệp nguồn | Tệp trên website | Kích thước mới |
| --- | --- | --- | --- |
| Re:Play | `1_Re_Play.png` | `assets/san-pham/re-play.webp` | 1222 × 864 |
| Sabi | `2_Sabi.png` | `assets/san-pham/sabi.webp` | 864 × 1222 |
| Uy Linh Mộc | `3_Uy linh mộc.png` | `assets/san-pham/uy-linh-moc.webp` | 1222 × 864 |
| Uyển Mộc | `3_Uyển Mộc.png` | `assets/san-pham/uyen-moc.webp` | 864 × 1220 |

Ảnh được chuyển sang WebP chất lượng 86, bỏ kênh alpha (ảnh đục hoàn toàn) và cập nhật `width`/`height` tương ứng trong `dist/index.html`. Wabi chưa có bản chỉnh sửa nên vẫn dùng `assets/san-pham/wabi.webp` (1050 × 742).

### 30/11/2026 — Tách ảnh trùng ở mục “Từ khối gỗ đến đôi guốc”

`assets/cau-chuyen/sau-deo.webp` trước đây dùng cho cả thẻ “Tạo phom & Cải tiến” và thẻ “Cơ sở Sáu Dẻo”. Thẻ “Tạo phom & Cải tiến” nay dùng ảnh riêng:

| Vị trí | Tệp nguồn | Tệp trên website | Kích thước |
| --- | --- | --- | --- |
| Từ khối gỗ đến đôi guốc · Tạo phom & Cải tiến | `data/cauchuyen/cssd.webp` | `assets/cau-chuyen/tao-phom.webp` | 680 × 425 |

Ảnh gốc vuông 680 × 680 được cắt phần trên theo tỉ lệ 16:10 (giữ trọn đầu và hai tay nghệ nhân), chuyển WebP chất lượng 86. Thẻ “Cơ sở Sáu Dẻo” vẫn giữ `assets/cau-chuyen/sau-deo.webp`.

## Nhận diện dùng chung

| Vị trí                                 | Ảnh hiện tại                        | Ảnh mới |
| -------------------------------------- | ----------------------------------- | ------- |
| Logo ở đầu trang, cạnh menu            | `assets/logo.webp` · 420 × 123      |         |
| Logo ở chân trang                      | `assets/logo.webp` · 420 × 123      |         |
| Biểu tượng tab trình duyệt của website | `assets/bieutuong.webp` · 240 × 240 |         |

## Trang chủ

| Vị trí | Ảnh hiện tại | Ảnh mới |
| --- | --- | --- |
| Đầu trang · Polaroid Re:Play, khung lớn bên trái | `assets/lookbook/re-play/2.webp` | |
| Đầu trang · Polaroid Wabi-Sabi, khung trên bên phải | `assets/lookbook/wabi-sabi/37.webp` | |
| Đầu trang · Polaroid Dấu Ấn Nam Phương, khung dưới bên phải | `assets/lookbook/nam-phuong/4.webp` | |
| Vòng xoay “5 mẫu guốc mộc hiện đại” · nền sân khấu | `assets/showcase/limestone-studio.webp` · 1550 × 1034 | |
| Vòng xoay · logo ở góc trên bên trái | `assets/logo.webp` | |
| Vòng xoay · ảnh dự phòng khi 3D không mở được | Dùng ảnh của mẫu đang chọn từ bảng [Chi tiết sản phẩm](#chi-tiết-sản-phẩm) | |
| Mục giới thiệu Re:Play · ảnh lớn cạnh phần mô tả | `assets/san-pham/re-play-trang-chu.webp` · 1222 × 1728 | |
| Mục giới thiệu Xưởng Thử Đồ 360° · ảnh trên thẻ “Xem 360°” | `assets/san-pham/wabi.webp` | |
| Thẻ “Quà tặng độc bản” | `assets/san-pham/uyen-moc.webp` | |
| Thẻ “Phối guốc theo gu” | `assets/san-pham/re-play.webp` | |
| Thẻ “Kể chuyện guốc mộc” | `assets/san-pham/uy-linh-moc.webp` | |

## Bộ sưu tập

### Ảnh trên thẻ sản phẩm

| Vị trí | Ảnh hiện tại | Ảnh mới |
| --- | --- | --- |
| Mộc Re:Play · ảnh trong thẻ ngang | `assets/san-pham/re-play.webp` | |
| Wabi-Sabi · Wabi, thẻ bên trái | `assets/san-pham/wabi.webp` | |
| Wabi-Sabi · Sabi, thẻ bên phải | `assets/san-pham/sabi.webp` | |
| Dấu Ấn Nam Phương · Uy Linh Mộc, thẻ bên trái | `assets/san-pham/uy-linh-moc.webp` | |
| Dấu Ấn Nam Phương · Uyển Mộc, thẻ bên phải | `assets/san-pham/uyen-moc.webp` | |

### Lookbook Mộc Re:Play

Các bảng Lookbook theo thứ tự hiển thị, từ trái sang phải và từ trên xuống. Khung ảnh dọc **3:4** có thể cắt nhẹ mép ảnh. Khi chọn ảnh mới, ưu tiên để thấy trọn đôi guốc và chọn bản không có logo ở góc.

| Vị trí | Nội dung ảnh hiện tại | Tệp hiện tại | Ảnh mới |
| --- | --- | --- | --- |
| Hiện ngay · 01 | Re:Play phối áo khoác đen và ống chân cao | `assets/lookbook/re-play/1.webp` | |
| Hiện ngay · 02 | Cận đế xuồng Re:Play và hình vẽ trên gỗ | `assets/lookbook/re-play/2.webp` | |
| Hiện ngay · 03 | Re:Play phối áo yếm đen và phụ kiện kim loại | `assets/lookbook/re-play/5.webp` | |
| Xem thêm · 01 | Re:Play phối áo lưới đen và túi nhỏ | `assets/lookbook/re-play/3.webp` | |
| Xem thêm · 02 | Cận Re:Play và ống chân đen | `assets/lookbook/re-play/4.webp` | |
| Xem thêm · 03 | Re:Play phối đồ Cyber-Goth, góc ba phần tư | `assets/lookbook/re-play/9.webp` | |
| Xem thêm · 04 | Cận cạnh ngoài đế guốc khi người mẫu nhấc chân | `assets/lookbook/re-play/10.webp` | |

### Lookbook Wabi-Sabi

| Vị trí | Nội dung ảnh hiện tại | Tệp hiện tại | Ảnh mới |
| --- | --- | --- | --- |
| Hiện ngay · 01 | Wabi phối váy vàng nhạt nhiều lớp | `assets/lookbook/wabi-sabi/35.webp` | |
| Hiện ngay · 02 | Cận quai hoa sen màu kem của Wabi | `assets/lookbook/wabi-sabi/37.webp` | |
| Hiện ngay · 03 | Sabi phối áo khoác denim và túi nâu | `assets/lookbook/wabi-sabi/24.webp` | |
| Hiện ngay · 04 | Cận Sabi khi mang với quần short denim | `assets/lookbook/wabi-sabi/25.webp` | |
| Xem thêm · 01 | Wabi phối váy vàng nhạt, dáng ngồi | `assets/lookbook/wabi-sabi/36.webp` | |
| Xem thêm · 02 | Wabi phối váy vàng, góc chính diện | `assets/lookbook/wabi-sabi/38.webp` | |
| Xem thêm · 03 | Cận đôi Wabi khi người mẫu ngồi bắt chéo chân | `assets/lookbook/wabi-sabi/39.webp` | |
| Xem thêm · 04 | Wabi phối váy vàng nhạt, góc nghiêng | `assets/lookbook/wabi-sabi/40.webp` | |
| Xem thêm · 05 | Cận đế gỗ và gấu váy khi mang Wabi | `assets/lookbook/wabi-sabi/41.webp` | |
| Xem thêm · 06 | Sabi phối bộ denim và túi xách nâu | `assets/lookbook/wabi-sabi/26.webp` | |
| Xem thêm · 07 | Sabi phối kính râm và áo denim | `assets/lookbook/wabi-sabi/27-b.webp` | |
| Xem thêm · 08 | Đôi Sabi nhìn từ trên khi đang mang | `assets/lookbook/wabi-sabi/27.webp` | |
| Xem thêm · 09 | Sabi phối denim, góc nghiêng | `assets/lookbook/wabi-sabi/30.webp` | |
| Xem thêm · 10 | Đôi Sabi trên bục sáng | `assets/lookbook/wabi-sabi/34.webp` | |

### Lookbook Dấu Ấn Nam Phương

| Vị trí | Nội dung ảnh hiện tại | Tệp hiện tại | Ảnh mới |
| --- | --- | --- | --- |
| Hiện ngay · 01 | Uy Linh Mộc phối váy trắng xếp tầng | `assets/lookbook/nam-phuong/51.webp` | |
| Hiện ngay · 02 | Cận họa tiết khắc trên đế gỗ nâu của Uy Linh Mộc | `assets/lookbook/nam-phuong/58.webp` | |
| Hiện ngay · 03 | Uyển Mộc phối váy hồng và áo kem | `assets/lookbook/nam-phuong/3.webp` | |
| Hiện ngay · 04 | Cận đôi Uyển Mộc với quai hoa văn | `assets/lookbook/nam-phuong/8.webp` | |
| Xem thêm · 01 | Uy Linh Mộc nhìn nghiêng cùng váy trắng | `assets/lookbook/nam-phuong/52.webp` | |
| Xem thêm · 02 | Dáng đế Uy Linh Mộc khi người mẫu nhấc chân | `assets/lookbook/nam-phuong/53.webp` | |
| Xem thêm · 03 | Người mẫu ngồi thấp khi mang Uy Linh Mộc | `assets/lookbook/nam-phuong/54.webp` | |
| Xem thêm · 04 | Cận đế gỗ nâu và quai trắng của Uy Linh Mộc | `assets/lookbook/nam-phuong/55.webp` | |
| Xem thêm · 05 | Uy Linh Mộc dưới gấu váy trắng khi bước đi | `assets/lookbook/nam-phuong/56.webp` | |
| Xem thêm · 06 | Uy Linh Mộc phối váy trắng, dáng đứng tựa tường | `assets/lookbook/nam-phuong/57.webp` | |
| Xem thêm · 07 | Người mẫu mang Uyển Mộc ngồi cạnh bình hoa | `assets/lookbook/nam-phuong/1.webp` | |
| Xem thêm · 08 | Uyển Mộc nhìn nghiêng khi người mẫu nhấc chân | `assets/lookbook/nam-phuong/2.webp` | |
| Xem thêm · 09 | Cận đôi Uyển Mộc khi mang với váy hồng | `assets/lookbook/nam-phuong/4.webp` | |
| Xem thêm · 10 | Uyển Mộc, tư thế ngồi cạnh bục hồng | `assets/lookbook/nam-phuong/5.webp` | |
| Xem thêm · 11 | Uyển Mộc, tư thế ngồi trên bục sáng | `assets/lookbook/nam-phuong/6.webp` | |
| Xem thêm · 12 | Uyển Mộc phối váy hồng xếp tầng, dáng đứng | `assets/lookbook/nam-phuong/7.webp` | |

## Chi tiết sản phẩm

| Vị trí | Ảnh hiện tại | Ảnh mới |
| --- | --- | --- |
| Re:Play · ảnh chính trang `#/re-play` | `assets/san-pham/re-play.webp` · 1222 × 864 | |
| Wabi · ảnh chính trang `#/wabi` | `assets/san-pham/wabi.webp` · 1050 × 742 | |
| Sabi · ảnh chính trang `#/sabi` | `assets/san-pham/sabi.webp` · 864 × 1222 | |
| Uy Linh Mộc · ảnh chính trang `#/uy-linh-moc` | `assets/san-pham/uy-linh-moc.webp` · 1222 × 864 | |
| Uyển Mộc · ảnh chính trang `#/uyen-moc` | `assets/san-pham/uyen-moc.webp` · 864 × 1220 | |

## Giỏ hàng

| Vị trí | Ảnh hiện tại | Ảnh mới |
| --- | --- | --- |
| Ảnh thu nhỏ của từng mẫu, cả ở trang Giỏ hàng và ngăn giỏ mở từ dock | Tự lấy ảnh chính của mẫu từ bảng [Chi tiết sản phẩm](#chi-tiết-sản-phẩm). Khung vuông 72 × 72 | |

## Cẩm nang phối đồ

| Vị trí | Ảnh hiện tại | Ảnh mới |
| --- | --- | --- |
| Dải ảnh phối đồ · ô 01, Re:Play | `assets/lookbook/re-play/5.webp` | |
| Dải ảnh phối đồ · ô 02, Sabi | `assets/lookbook/wabi-sabi/24.webp` | |
| Dải ảnh phối đồ · ô 03, Wabi | `assets/lookbook/wabi-sabi/35.webp` | |

## Câu chuyện và sứ mệnh

Ảnh quy trình và đội ngũ hiển thị trong khung ngang **16:10**.

| Vị trí | Ảnh hiện tại | Ảnh mới |
| --- | --- | --- |
| Câu chuyện thương hiệu & Sứ mệnh · ảnh ghép các công đoạn làm guốc | `assets/cau-chuyen-nghe-nhan.webp` · 1440 × 810 | |
| Từ khối gỗ đến đôi guốc · Tạo phom & Cải tiến | `assets/cau-chuyen/tao-phom.webp` · 680 × 425 | |
| Từ khối gỗ đến đôi guốc · Chế tác & Hoàn thiện | `assets/cau-chuyen/che-tac.webp` | |
| Từ khối gỗ đến đôi guốc · Biến hóa & Kiểm tra | `assets/cau-chuyen/thu-guoc.webp` | |
| Nghệ nhân & Đội ngũ · Cơ sở Guốc gỗ mỹ nghệ Sáu Dẻo | `assets/cau-chuyen/sau-deo.webp` | |
| Nghệ nhân & Đội ngũ · Nhóm FLEXUAL | `assets/cau-chuyen/flexual.webp` | |

## Tạp chí

Các ảnh bài viết lấy từ dữ liệu xuất bản trong Google Sheet. Nếu muốn thay ảnh bài cụ thể, ghi tiêu đề hoặc đường dẫn bài và vị trí ảnh trong cột **Ảnh mới**. Trang danh sách Tạp chí hiện hiển thị tiêu đề và tóm tắt.

| Vị trí | Nguồn hiện tại | Ảnh mới |
| --- | --- | --- |
| Chi tiết bài viết · ảnh bìa dưới phần tóm tắt | Trường **Ảnh bìa** của từng bài trong quản trị | |
| Chi tiết bài viết · ảnh chèn trong nội dung | Link HTTPS trong cú pháp Markdown `![Mô tả](https://...)` của từng bài | |
| Quản trị Tạp chí · bản xem trước ảnh bìa | Dùng trường **Ảnh bìa** đang nhập | |
| Quản trị Tạp chí · bản xem trước ảnh trong nội dung | Dùng link ảnh trong nội dung Markdown đang soạn | |

## Quản trị và báo cáo cuối kỳ

| Vị trí | Ảnh hiện tại | Ảnh mới |
| --- | --- | --- |
| Quản trị · logo trên màn hình đăng nhập | `assets/logo.webp` | |
| Quản trị · logo trên thanh điều hướng | `assets/logo.webp` | |
| Quản trị · biểu tượng tab trình duyệt | Hình vuông nâu bo góc, SVG nhúng trong `quantrivien/index.html` | |
| Báo cáo · biểu tượng tab trình duyệt | `assets/bieutuong.webp` | |
| Báo cáo · ảnh bìa ở slide “Mở đầu” | `assets/bia.webp` · 1800 × 684 | |
| Báo cáo · slide “Nhận diện và sản phẩm”, thẻ Mộc Re:Play | `assets/san-pham/re-play.webp` | |
| Báo cáo · slide “Nhận diện và sản phẩm”, thẻ Wabi-Sabi | `assets/san-pham/wabi.webp` | |
| Báo cáo · slide “Nhận diện và sản phẩm”, thẻ Dấu Ấn Nam Phương | `assets/san-pham/uy-linh-moc.webp` | |
| Báo cáo · slide “Minh chứng”, thẻ Website | `assets/san-pham/sabi.webp` | |
| Báo cáo · hộp phóng ảnh | Dùng ảnh được bấm trong bốn thẻ sản phẩm và Website ở trên | |

## Đồ họa tạo bằng mã và tư liệu chưa dùng

- **Vòng xoay Trang chủ và Xưởng Thử Đồ 360°** dùng các mô hình `re-play.glb`, `wabi.glb`, `sabi.glb`, `uy-linh-moc.glb` và `uyen-moc.glb` trong `assets/showcase/`. Vòng xoay còn dùng ảnh môi trường `assets/showcase/studio_small_03_1k.hdr` cho ánh sáng 3D. Quai trong Xưởng được vẽ bằng mã.
- **Biểu tượng** ở dock, điều hướng, ưu điểm sản phẩm, giới thiệu Xưởng, liên hệ, chân trang và màn hình quản trị là SVG trong mã. Dải lụa trên trang, lớp vân hạt ở quản trị và báo cáo, cùng các biểu đồ báo cáo cũng được tạo bằng mã.
- **Tệp chưa gắn vào giao diện cố định** gồm `assets/bia-nho.webp` và `assets/placeholder.png`. Trang Trạm trải nghiệm & Workshop DIY chưa có ô ảnh.
- **Ảnh nguồn trong `data/` chưa đưa lên website:** bộ ảnh workshop (`data/[GÓT MỘC] Ảnh website /workshop1/`, `workshop2/`) và ảnh minh họa `data/[GÓT MỘC] Ảnh website /Cẩm nang phối đồ/Gemini_Generated_Image_rnteenrnteenrnte.png`.
