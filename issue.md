17-12-2026

- nâng khả năng phểu tấn công từ phần sân nhà => hiện tại khi lấy được banh từ phần sân nhà thì khả năng triển khai tấn công chưa cao, cần cải thiện khả năng phối hợp giữa các tuyến để tạo ra các cơ hội nguy hiểm hơn. Các cầu thủ hiện tại chỉ phất bổng lên tiền đạo trên cùng khi có banh từ phần sân nhà, nhưng chưa có sự phối hợp tốt giữa các tuyến. Đặc biệt là tuyến giữa và tuyến tiền đạo cần phối hợp tốt hơn để tạo ra các cơ hội nguy hiểm hơn
- skills sút đang bị sài ngay lập tức khi có thể => mặc dù theo logic của tôi là 1 trận phải sài 2,3 lần 1 kĩ năng nhưng khi chơi thì các cầu thủ lại sài ngay lập tức khi có thể, dẫn đến việc không tận dụng được tối đa sức mạnh của kĩ năng. Cần cải thiện việc sử dụng kĩ năng một cách chiến lược hơn, chỉ sử dụng khi có cơ hội tốt để ghi bàn và tình huống phù hợp (tỉ lệ vào không quá thấp).
- các cầu thủ di chuyển quá chậm khi tham gia tấn công, khi tấn công hay phòng thủ các cầu thủ tham gia phải giữ tốc độ cao, đặc biệt là các tiền vệ và tiền đạo cần di chuyển nhanh hơn để tạo khoảng trống và nhận bóng
- bug => các tình huống chuyền banh => quả banh di chuyển trên sân đến 1 vị trí rồi bị giật lại về hướng cầu thủ lao vào lấy banh => đảm bảo trái banh luôn live và không bị giật
- lập tình huống các quyết định chuyền banh hay carry mặc dù phía trước là 1 khoảng trống có thể carry => dẫn lên tiếp thì có nhiều cơ hội hơn thay vì chuyền
- tình huống khi tấn công ra biên => hiện tại ít CM lại gần để nhận banh và phối hợp, dẫn đến việc tấn công ra biên chưa hiệu quả. Cần cải thiện khả năng di chuyển của các tiền vệ để hỗ trợ tấn công ra biên tốt hơn.
- các cầu thủ ít dribble qua người 1 vs 1 luôn lựa chọn chuyền banh (chỉ có Loki khi có skill là dribble qua người mới thực hiện) => cần cải thiện khả năng dribble qua người của các cầu thủ để tạo ra các cơ hội nguy hiểm hơn, đặc biệt là khi đối phương đang áp sát.
- khi sút, chuyền bổng vào => thủ môn phá banh => theo UI trái banh còn chưa chạm thủ môn nhưng thực tế đã chạm => cần cải thiện tình huống này để tránh gây khó chịu cho người chơi.

19-12-2026

- đá phạt chuyền ngắn mà cầu thủ nhận không nhận được dù không gian đang thoáng
- thêm logic và chỉ số chân thuận theo 5 cấp độ (tự đặt tên), thêm logic sút bóng bằng chân thuận hay không thuận ảnh hưởng độ chính xác và lực sút => từ đó update logic cầu thủ đưa banh vào chân thuận nếu có thể để dứt điểm

25-12-2026
- phạm lỗi ở tình huống tấn công ăn bàn rõ ràng => tăng mạnh án phạt => hiện tại khi phạm lỗi ở tình huống tấn công ăn bàn rõ ràng thì án phạt chưa đủ mạnh, dẫn đến việc cầu thủ phạm lỗi vẫn có thể tiếp tục chơi => và cũng update tư duy cầu thủ khi phạm lỗi ở tình huống tấn công ăn bàn rõ ràng sẽ bị phạt nặng hơn, dẫn đến việc cầu thủ sẽ cân nhắc hơn khi phạm lỗi ở tình huống này.
- phạm lỗi trong vòng 16m mới penaty
- check lại tình huống tấn công gần khung thành thay vì sút mà cầu thủ lại chuyền => dẫn đến việc bỏ lỡ cơ hội ghi bàn rõ ràng, cần cải thiện tư duy cầu thủ khi tấn công gần khung thành để tăng khả năng ghi bàn

29-12-2026
- các tình huống phá bóng => trái bóng văng ra ngoài rồi đứng im và văng ra rất nhanh => trái banh phải banh di chuyển chậm hơn và có quỹ đạo rõ ràng hơn để người chơi có thể can thiệp vào tình huống phá bóng => và hiện tại khi chạm đất trái banh đứng im, nó phải lăn tiếp giống thực tế
- hậu vệ cắt banh => hoạt ảnh hậu vệ giật quá nhanh => cần cải thiện hoạt ảnh hậu vệ cắt banh để nó diễn ra chậm hơn và có quỹ đạo rõ ràng dễ nhìn.
- phạt góc trái banh banh di chuyển quá nhanh => cần cải thiện tốc độ di chuyển của trái banh khi phạt góc để người chơi có thể can thiệp vào tình huống phạt góc tốt hơn.

30-12-2026
- các tình huống chuyền bổng chọt khe => xong tất cả cầu thủ chạy thiệt nhanh để lấy bóng (toàn bộ ) => nhịp độ trận đấu bị phá vỡ, cần cải thiện nhịp độ trận đấu khi có tình huống chuyền bổng chọt khe để các cầu thủ không chạy quá nhanh và giữ nhịp độ trận đấu ổn định hơn.
- cầu thủ bức tốc không bóng quá nhanh làm hỏng nhịp độ
- tank tackle: bật lên => cầu thủ đội bạn đưa banh chứ không phải lao vào cướp banh => cần cải thiện tình huống tank tackle để cầu thủ lao vào cướp banh thay vì bật lên và đưa banh cho đội bạn.