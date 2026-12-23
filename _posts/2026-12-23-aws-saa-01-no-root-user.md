---
title: "Road to AWS SAA #1: My AWS Account Has No Root User"
title_vi: "Hành trình AWS SAA #1: Tài khoản AWS của tôi không có root user"
date: 2026-12-23 14:24:00 +0700
excerpt: "I started studying for the AWS Solutions Architect – Associate exam and got stuck on the very first setup step: signing in as root. It turns out there was no root to sign in as."
excerpt_vi: "Tôi bắt đầu ôn thi AWS Solutions Architect – Associate và kẹt ngay ở bước cài đặt đầu tiên: đăng nhập root. Hóa ra chẳng có root nào để đăng nhập cả."
tags: ["AWS", "AWS SAA", "IAM", "Certification"]
---

<div data-lang-content="en" markdown="1">

I have started preparing for the AWS Certified Solutions Architect – Associate exam (SAA-C03), and I want to write the journey down as it happens, wrong turns included. The first wrong turn came sooner than I expected: I couldn't get past the sign-in page.

## Two tabs, one email

I had two browser tabs open. In one, I was happily inside the AWS console. In the other, I typed the same Gmail address into the "Root user" form, and AWS told me that no account with that sign-in information existed.

My first guess was a typo. But the message wasn't about a wrong password. It said the account did not exist, while the tab next to it was showing me that very account.

## There was no root to find

The clue was in the console itself: it said "New Project" and had buttons for managing projects and a team. That is what an account from AWS's newer sign-up flow looks like. According to [the AWS documentation](https://docs.aws.amazon.com/accounts/latest/reference/sign-up-for-aws.html), this flow does not create a root user at all. An AWS Builder ID owns the project instead.

Think of an apartment building. In the classic setup, you own the building and hold a master key that opens every door: that is root. In the new setup, you rent a furnished apartment. You have your own key and you can live there comfortably, but there is no master key in your drawer, because somebody else runs the building. I was standing at the front desk asking for a key that had never been cut.

![A classic AWS account is owned by a root user; an account from the new sign-up is owned by an AWS Builder ID and has no root user](/assets/images/aws/root-vs-builder-id.svg)

> **Read the error literally.** "Does not exist" and "wrong password" are different problems. I would have saved time by believing the message instead of retyping my email.
{: .callout .callout-key}

## When the tutorial and the account disagree

I was following an onboarding guide from 2025 with three steps: set an account alias, let IAM users see billing, and turn on MFA for root. All reasonable advice, but written for the classic kind of account. In mine, IAM users are for programmatic access only and can't sign in to the console, so an alias that gives them a prettier sign-in link has very little to do. And I can't put MFA on a root user I don't have.

The idea behind the third step still holds, though: protect the identity that owns everything. In my case that is the login I signed up with, so that is where MFA belongs.

> **There is a door that only opens one way.** Activating "advanced features" does create a management account with a root user, but it requires a paid plan first, AWS says it cannot be reversed, and the existing project still can't be signed in to as root.
{: .callout .callout-warn}

## What I'm taking into the exam

I decided to keep this account for labs. The exam, however, still expects me to know the classic model well: what only root can do, why you lock root away, and why everyday work belongs to other identities. So I will learn that part from the documentation rather than by clicking around, and remember that what my console shows is not the whole picture.

My plan has twelve phases, from IAM through compute, storage, databases and networking to a final round of practice exams, over roughly ten to twelve weeks. Next up is the first real lab: a security group, an EC2 instance serving a web page, and an IAM role that lets it talk to S3 without a single access key on the machine. I'll write about that one once I have broken it a few times.

</div>
<div data-lang-content="vi" markdown="1">

Tôi đã bắt đầu ôn thi chứng chỉ AWS Certified Solutions Architect – Associate (SAA-C03), và muốn ghi lại hành trình này ngay khi nó diễn ra, kể cả những lần đi nhầm đường. Lần nhầm đầu tiên đến sớm hơn tôi nghĩ: tôi không qua nổi trang đăng nhập.

## Hai tab, một email

Tôi đang mở hai tab trình duyệt. Ở một tab, tôi đã vào được AWS console ngon lành. Ở tab còn lại, tôi nhập đúng địa chỉ Gmail đó vào form "Root user", và AWS báo không có tài khoản nào khớp với thông tin đăng nhập này.

Tôi đoán ngay là mình gõ nhầm. Nhưng thông báo đâu có nói sai mật khẩu. Nó nói tài khoản không tồn tại, trong khi tab bên cạnh đang hiện chính tài khoản đó.

## Làm gì có root mà tìm

Manh mối nằm ngay trong console: nó ghi "New Project" và có các nút quản lý project, quản lý team. Đó là giao diện của tài khoản tạo theo luồng đăng ký mới của AWS. Theo [tài liệu của AWS](https://docs.aws.amazon.com/accounts/latest/reference/sign-up-for-aws.html), luồng này hoàn toàn không tạo root user. Thay vào đó, một AWS Builder ID sẽ sở hữu project.

Hãy hình dung một tòa chung cư. Với kiểu cũ, bạn là chủ tòa nhà và giữ chiếc chìa khóa vạn năng mở được mọi cánh cửa: đó là root. Với kiểu mới, bạn thuê một căn hộ đầy đủ nội thất. Bạn có chìa khóa riêng và sống thoải mái, nhưng trong ngăn kéo không có chìa vạn năng nào, vì tòa nhà do người khác vận hành. Còn tôi thì đang đứng ở quầy lễ tân, đòi một chiếc chìa chưa từng được làm ra.

![Tài khoản AWS kiểu cũ do root user sở hữu; tài khoản đăng ký kiểu mới do AWS Builder ID sở hữu và không có root user](/assets/images/aws/root-vs-builder-id.svg)

> **Hãy đọc thông báo lỗi đúng theo nghĩa đen.** "Không tồn tại" và "sai mật khẩu" là hai vấn đề khác nhau. Nếu tin vào thông báo thay vì gõ lại email, tôi đã đỡ mất thời gian.
{: .callout .callout-key}

## Khi bài hướng dẫn và tài khoản không khớp nhau

Tôi đang làm theo một bài hướng dẫn từ năm 2025 gồm ba bước: đặt alias cho tài khoản, cho IAM user xem billing, và bật MFA cho root. Toàn lời khuyên hợp lý, nhưng viết cho tài khoản kiểu cũ. Ở tài khoản của tôi, IAM user chỉ dùng được qua code hoặc CLI chứ không đăng nhập được vào console, nên alias, thứ giúp họ có link đăng nhập đẹp hơn, gần như chẳng để làm gì. Và tôi cũng không thể bật MFA cho một root user mà mình không có.

Dù vậy, ý tưởng đằng sau bước thứ ba vẫn đúng: hãy bảo vệ danh tính đang sở hữu mọi thứ. Với tôi, đó là tài khoản tôi đã dùng để đăng ký, nên MFA phải nằm ở đó.

> **Có một cánh cửa chỉ mở một chiều.** Kích hoạt "advanced features" đúng là sẽ tạo ra một management account có root user, nhưng phải lên gói trả phí trước, AWS nói rõ là không thể hoàn tác, và project hiện có vẫn không đăng nhập bằng root được.
{: .callout .callout-warn}

## Điều tôi mang theo vào phòng thi

Tôi quyết định giữ tài khoản này để làm lab. Nhưng đề thi vẫn đòi hỏi tôi nắm vững mô hình cũ: việc gì chỉ root mới làm được, vì sao phải cất root đi, và vì sao việc hằng ngày nên giao cho danh tính khác. Vì vậy phần đó tôi sẽ học từ tài liệu thay vì bấm thử, và luôn nhớ rằng những gì console của tôi hiển thị chưa phải là toàn bộ bức tranh.

Kế hoạch của tôi có mười hai giai đoạn, đi từ IAM qua compute, storage, database, networking rồi kết thúc bằng vòng luyện đề, trong khoảng mười đến mười hai tuần. Tiếp theo là bài lab thực sự đầu tiên: một security group, một máy EC2 phục vụ trang web, và một IAM role cho phép nó làm việc với S3 mà không cần đặt access key nào trên máy. Tôi sẽ viết về bài đó sau khi đã làm hỏng nó vài lần.

</div>
