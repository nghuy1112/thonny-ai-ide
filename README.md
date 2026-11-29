# Thonny IDE Web

## Chạy trên máy

Cần Node.js 22.12 trở lên. Cài dependencies bằng `npm ci` rồi chạy `npm run build` một lần. Mở cửa sổ IDE riêng trên Windows bằng `npm run desktop` hoặc mở bản web đã build bằng `npm start` tại [http://127.0.0.1:3000](http://127.0.0.1:3000). Dùng `npm run dev` khi chỉnh mã nguồn bản web.

## Dùng AI

- **Run with AI (Alt+S)**. Viết đề bài trong dòng `# ...` hoặc một khối `"""..."""` đứng riêng trong editor. Kết quả được sao chép vào clipboard. Dòng `finish` trong Shell tự biến mất sau hai giây.
- **Assistant (Ctrl+L)**. Nhấn phím tắt để bật hoặc tắt khung Assistant. Nhập văn bản, chọn ảnh bằng nút kẹp giấy hoặc dán ảnh trực tiếp. Dùng Enter để gửi và Shift+Enter để xuống dòng. Nút Sao chép lấy toàn bộ code. Trong tab trình duyệt giữ Ctrl+L cho thanh địa chỉ, dùng Alt+A hoặc View → Assistant.
- **Model AI**. Mở menu ≡ ở góc dưới bên phải để chọn model Gemini và OpenAI. App lưu lựa chọn cho cả hai luồng. Python là ngôn ngữ mặc định. Bạn có thể yêu cầu C++ hoặc ngôn ngữ khác ngay trong đề bài.

Đặt khóa API ở server trong `.env.local` theo [mẫu cấu hình](.env.example). Thứ tự ưu tiên là Gemini 1 → Gemini 2 → OpenAI → Gemini 3. App thử model dự phòng khi các lượt dùng model đã chọn thất bại. Các lượt sử dụng trực tiếp Gemini API hoặc OpenAI API.

Editor, Shell và Debug chạy trong web app. Shell và Debug hiện dùng trình thông dịch mô phỏng, nên muốn chạy đúng môi trường của hệ thống chấm thì sử dụng Python hoặc trình biên dịch tương ứng.

## Kiểm tra

Chạy `npm run lint`, `npm test` và `npm run build`.
