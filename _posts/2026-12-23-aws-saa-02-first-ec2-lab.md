---
title: "Road to AWS SAA #2: One Small EC2 Lab, Eight Exam Questions"
title_vi: "Hành trình AWS SAA #2: Một bài lab EC2 nhỏ, tám câu hỏi thi"
date: 2026-12-23 14:34:00 +0700
excerpt: "A firewall, a server, a web page and a role. My first AWS lab was small, but almost every step hides an exam question. Here is what I learned, what I got wrong, and eight practice questions with answers."
excerpt_vi: "Một firewall, một server, một trang web và một role. Bài lab AWS đầu tiên của tôi rất nhỏ, nhưng gần như bước nào cũng giấu một câu hỏi thi. Đây là những gì tôi học được, chỗ tôi làm sai, và tám câu luyện tập kèm đáp án."
tags: ["AWS", "AWS SAA", "EC2", "IAM", "Security Groups", "Certification"]
---

<div data-lang-content="en" markdown="1">

In the last post I got stuck at the sign-in page. This time I built something: a virtual server that serves a web page and can talk to S3 without a password stored on it. Then I deleted it. The lab is short, but the exam loves the decisions hidden inside it, so I'm going through it slowly, and there are eight practice questions at the end.

## The lab in one minute

The exercise has five parts. Create a security group that allows SSH and HTTP. Launch an EC2 instance with a key pair. Connect to it and open its web page. Give it an IAM role so it can list S3 buckets. Terminate everything.

Picture a small shop. The EC2 instance is the shop itself, the security group is the guard at the door, the key pair is the owner's key to the back office, and the IAM role is a staff badge that opens the company warehouse. Most of my mistakes came from mixing up which of these does what.

## Security groups: the guard who remembers

A security group is a firewall attached to an instance. Mine had two inbound rules: port 22 for SSH and port 80 for HTTP, both open to `0.0.0.0/0`, which means any IPv4 address on the internet. That is right for a public web page. For SSH it is only acceptable in a short-lived lab; on a real server I would allow my own IP address, or not open the port at all.

The word to remember is **stateful**. If the guard lets a visitor in, the visitor can leave without being checked again. So a web server answers its visitors even when there are no outbound rules. What it can't do without them is start its own connections, such as downloading a package.

A network ACL is the other firewall, and it guards a whole subnet instead of one instance. It is **stateless**: it forgets everyone, so traffic has to be allowed in both directions. It is also the one that can say no.

![A request passes the network ACL, then the security group, then reaches the server; the reply is remembered by the security group but checked again by the network ACL](/assets/images/aws/request-path.svg)

| | Security group | Network ACL |
|---|---|---|
| Protects | An instance (its network interface) | A whole subnet |
| Memory | Stateful: replies are automatic | Stateless: allow both directions |
| Rules | Allow only | Allow and deny |
| Evaluation | All rules together | In number order, first match wins |

> **Need to block one IP address?** A security group can't, because it has no deny rules. That sentence alone answers a whole family of exam questions.
{: .callout .callout-key}

## Launching the instance: small choices that matter

Launching EC2 looks like filling in a form, but each field is a concept. The **AMI** is the disk image the server starts from. The **instance type** is how much CPU and memory you rent. The **key pair** is split in two: AWS puts the public half on the server, and you download the private half once. Lose it, and AWS can't give you another copy.

Then there is **user data**, a script that by default runs as root on the first boot only. This one turns an empty Linux machine into a web server:

```bash
#!/bin/bash
dnf install -y httpd
echo "<h1>Hello from EC2</h1>" > /var/www/html/index.html
systemctl enable --now httpd
```

It is convenient, but every new machine has to repeat the installation. If servers must be ready quickly, the usual answer is to do the slow work once, save the result as a custom AMI (often called a golden AMI), and launch from that.

One surprise was my own doing. The exercise asked for `us-east-1`, and my server ended up in Mumbai, `ap-south-1`. Nothing broke, but security groups, key pairs and AMIs belong to a region, so a resource that seems to have vanished is often just sitting in another one. IAM is different: it is global, so the same role worked regardless.

## Connecting, and the error I earned

My first SSH attempt failed with a loud warning about an unprotected private key file. The message was about permissions, so permissions were what I looked at. The real problem was simpler: I had given `-i` the path of a folder instead of the key file inside it.

```powershell
# Wrong: this is a folder
ssh -i "D:\learning" ec2-user@PUBLIC_IP

# Right: this is the key file
ssh -i "C:\path\to\saa-key.pem" ec2-user@PUBLIC_IP
```

SSH does insist that nobody else can read your private key, so on Windows you may also need to tighten the file's permissions with `icacls`. Just run it on the key file, never on the whole folder.

The way a connection fails is a clue in itself. I now keep this small table in my head:

| Symptom | Where to look first |
|---|---|
| It hangs, then times out | The network: security group, network ACL, route, or the wrong IP |
| Connection refused | The server was reached, but nothing is listening on that port |
| Permission denied (publickey) | The network is fine: wrong key or wrong username |

> **Timeouts point to the network, refusals point to the server.** A security group silently drops traffic it doesn't allow, which is why a missing rule looks like endless waiting and not like an error.
{: .callout .callout-tip}

## The IAM role: a badge instead of a password

This is the part I would keep if I could keep only one. A fresh server has no permission to touch S3, and `aws s3 ls` stops with a complaint about missing credentials. The tempting fix is to run `aws configure` and paste in an access key. It works, and it is the wrong answer: a long-lived secret now sits on a disk, waiting to be copied, leaked or forgotten.

A role is a badge the server wears instead. It has two halves. The **trust policy** says who may wear the badge, here the EC2 service. The **permissions policy** says which doors it opens, here S3. The server fetches temporary credentials from the instance metadata service, and AWS replaces them before they expire. The AWS CLI and SDKs find them on their own.

![An IAM role reaches the instance through an instance profile; the instance gets temporary credentials from the metadata service and uses them to call S3](/assets/images/aws/iam-role-flow.svg)

I lost a few minutes here too. After creating the role I sat on the IAM page looking for a "Next" button to attach it. There isn't one. You create the role in IAM, but you attach it from the EC2 side, under **Actions → Security → Modify IAM role**. Behind the scenes, the role is delivered in a container called an **instance profile**, which the console creates for you. An instance has one role at a time, and you can change it without a restart.

To check which badge the server is wearing, ask it:

```bash
aws sts get-caller-identity
aws s3 ls
```

> **`AmazonS3FullAccess` is a lab shortcut.** It opens every bucket in the account for reading, writing and deleting. In real work, grant only the actions and the bucket that the application needs.
{: .callout .callout-warn}

## Cleaning up: stop is not terminate

Stopping an instance is like closing the shop for the night. You no longer pay for the compute, but the disk (an EBS volume) is still there and still costs money. When you start it again, the automatically assigned public IP address has usually changed. If the address must stay the same, you need an Elastic IP, or better, a DNS name in front of a load balancer.

Terminating is demolishing the shop. The instance is gone for good, and by default its root volume goes with it. Extra volumes that you attached yourself usually stay behind and keep costing money. That is why my last step was to look at the Volumes page and not just at the word "Terminated".

![Stopping keeps the disks and lets the instance start again; terminating deletes the root volume by default and cannot be undone](/assets/images/aws/stop-vs-terminate.svg)

## Eight questions in the exam's style

I wrote these myself to practise the format. They are not real exam questions. Try to answer before opening each explanation, and look for the phrase in the scenario that decides it.

### Question 1: Reaching S3 from EC2

An application on Amazon EC2 instances must read objects from an S3 bucket. The security team forbids long-term credentials on the servers. Which solution is the MOST secure?

- **A.** Create an IAM user and store its access keys in a configuration file on each instance.
- **B.** Create an IAM role with read access to the bucket and attach it to the instances.
- **C.** Store access keys in the instance user data.
- **D.** Make the bucket public and restrict access by object name.

<details markdown="1">
<summary>Answer and explanation</summary>

**B.** The deciding phrase is "forbids long-term credentials". A role supplies temporary credentials that rotate automatically. A and C both leave permanent keys on the server, and user data can be read from the instance itself. D exposes the data to everyone.

</details>

### Question 2: Blocking an attacker

A public web server is receiving malicious requests from a single IP address. The server's security group allows HTTP from `0.0.0.0/0`. A solutions architect must block that address and keep the site available to everyone else. What should the architect do?

- **A.** Add a deny rule for the address to the security group.
- **B.** Remove the outbound rules from the security group.
- **C.** Add an inbound deny rule for the address to the subnet's network ACL, numbered lower than the allow rule.
- **D.** Move the instance to a private subnet.

<details markdown="1">
<summary>Answer and explanation</summary>

**C.** Security groups have no deny rules, which removes A. Network ACLs do, and they are read in number order, so the deny must come before the allow. B doesn't stop incoming requests, and D takes the site away from everybody.

</details>

### Question 3: The page that never loads

A company launches an EC2 instance with a public IP address in a public subnet that uses the default network ACL. An administrator can connect over SSH and confirms that the web server is running on port 80. Browsers time out when they open the site. What is the MOST likely cause?

- **A.** The security group has no outbound rule for port 80.
- **B.** The security group has no inbound rule for port 80.
- **C.** The instance has no IAM role.
- **D.** The key pair is not valid for HTTP.

<details markdown="1">
<summary>Answer and explanation</summary>

**B.** SSH works, so the route and the public IP are fine. A timeout suggests dropped traffic. A is the trap: security groups are stateful, so replies need no outbound rule. IAM roles control calls to AWS services, not visitors to a website, and key pairs have nothing to do with HTTP.

</details>

### Question 4: The address that keeps changing

A partner allows traffic only from a fixed IP address. A company's application runs on one EC2 instance that is stopped every night and started every morning. The partner reports that the connection breaks every day. Which solution needs the LEAST operational effort?

- **A.** Allocate an Elastic IP address and associate it with the instance.
- **B.** Send the partner the new address every morning.
- **C.** Choose a larger instance type.
- **D.** Reboot the instance instead of connecting to it again.

<details markdown="1">
<summary>Answer and explanation</summary>

**A.** An automatically assigned public IP is released when the instance stops. An Elastic IP stays with your account until you release it. B works but is daily manual labour, which "least operational effort" rules out. C and D don't address the change. Remember that AWS charges for public IPv4 addresses, including an Elastic IP on a stopped instance.

</details>

### Question 5: Protecting the database tier

Web servers in an Auto Scaling group connect to a MySQL database on EC2. The web servers' IP addresses change as the group scales. Only the web servers may reach the database on port 3306. What should a solutions architect configure?

- **A.** An inbound rule on the database security group that allows port 3306 from `0.0.0.0/0`.
- **B.** An inbound rule that lists each web server's current IP address.
- **C.** An inbound rule that allows port 3306 from the web servers' security group.
- **D.** An outbound rule on the database security group that allows port 3306.

<details markdown="1">
<summary>Answer and explanation</summary>

**C.** A security group rule can name another security group as its source. Any instance that joins the web group is allowed automatically, however often the addresses change. A is open to everyone, B breaks at the next scaling event, and D controls the wrong direction.

</details>

### Question 6: Administration without port 22

A company must give administrators shell access to EC2 instances in private subnets. Policy forbids open inbound ports, bastion hosts and SSH key management. Which solution meets these requirements?

- **A.** Open port 22 to the company's office address range.
- **B.** Use AWS Systems Manager Session Manager, with an instance role that grants the required permissions.
- **C.** Put a shared key pair on every instance.
- **D.** Assign an Elastic IP address to each instance.

<details markdown="1">
<summary>Answer and explanation</summary>

**B.** With Session Manager, an agent on the instance makes an outbound connection to Systems Manager, so no inbound port or key is needed. The instance does need the agent, a suitable role and a path to the service, such as a NAT gateway or VPC endpoints. A opens a port, C still relies on keys, and D only adds a public address.

</details>

### Question 7: Servers that start too slowly

An Auto Scaling group launches instances that install software through user data. Installation takes 12 minutes, so new capacity arrives too late during traffic spikes. The software rarely changes. How can a solutions architect reduce the launch time?

- **A.** Create a custom AMI with the software already installed and use it in the launch template.
- **B.** Move the installation commands to a longer user data script.
- **C.** Attach an IAM role with administrator access.
- **D.** Add more inbound rules to the security group.

<details markdown="1">
<summary>Answer and explanation</summary>

**A.** "The software rarely changes" is the hint: do the slow work once and reuse the image. User data is still useful for small settings that differ at launch. B keeps the slow step, while C and D have no effect on installation time.

</details>

### Question 8: Keeping the data after termination

A team stores analysis results on the root EBS volume of an EC2 instance. The instance will be terminated, but the volume must be kept. The instance uses default settings. What should the team do before termination?

- **A.** Nothing, because root volumes are always kept.
- **B.** Set the `DeleteOnTermination` attribute of the root volume to `false`.
- **C.** Attach an Elastic IP address.
- **D.** Remove the instance's IAM role.

<details markdown="1">
<summary>Answer and explanation</summary>

**B.** By default, the root volume is deleted together with the instance. Changing the attribute keeps it. A states the opposite of the default, and C and D don't affect storage. Taking a snapshot is also a sensible backup, but the question asks to keep the volume itself.

</details>

## How I read these questions now

Two or three options are usually easy to discard, and the last two are separated by a few words in the scenario. These are the ones I have started to underline:

| When the question says | Think of |
|---|---|
| "No long-term credentials" on EC2 | IAM role |
| "Block a specific IP address" | Network ACL deny rule |
| "Timeout" on a public instance | Inbound security group rule first |
| "Only the web tier may connect" | Security group as the source |
| "No open ports, no SSH keys" | Session Manager |
| "Reduce launch time" | Custom AMI |
| "Fixed public IP address" | Elastic IP |

What stays with me is that the lab took less time than understanding it. Clicking the buttons taught me where things are; getting stuck taught me why they are there. I'll keep breaking things in the next one.

To make it stick, I turned these ideas into [three small recall games](/play/aws-saa/).

</div>
<div data-lang-content="vi" markdown="1">

Ở bài trước, tôi kẹt ngay trang đăng nhập. Lần này tôi đã dựng được một thứ thật sự: một máy chủ ảo phục vụ trang web và làm việc được với S3 mà không cần lưu mật khẩu nào trên máy. Rồi tôi xóa nó đi. Bài lab ngắn thôi, nhưng đề thi rất thích những quyết định ẩn bên trong nó, nên tôi sẽ đi chậm từng phần, và cuối bài có tám câu luyện tập.

## Bài lab trong một phút

Bài tập gồm năm phần. Tạo security group cho phép SSH và HTTP. Khởi tạo một máy EC2 kèm key pair. Kết nối vào máy và mở trang web của nó. Gắn IAM role để máy liệt kê được các bucket S3. Cuối cùng là xóa hết.

Hãy hình dung một cửa hàng nhỏ. Máy EC2 là cửa hàng, security group là bác bảo vệ ở cửa, key pair là chìa khóa vào phòng quản lý của chủ tiệm, còn IAM role là thẻ nhân viên để mở kho hàng của công ty. Phần lớn lỗi của tôi đến từ việc lẫn lộn thứ nào làm việc gì.

## Security group: bác bảo vệ có trí nhớ

Security group là firewall gắn với một máy. Của tôi có hai rule chiều vào: port 22 cho SSH và port 80 cho HTTP, đều mở cho `0.0.0.0/0`, tức là mọi địa chỉ IPv4 trên internet. Với một trang web công khai thì như vậy là đúng. Với SSH thì chỉ chấp nhận được trong bài lab ngắn; trên server thật, tôi sẽ chỉ cho IP của mình, hoặc không mở port này luôn.

Từ cần nhớ là **stateful**. Bác bảo vệ đã cho khách vào thì khách ra về không bị kiểm tra lại. Vì vậy web server vẫn trả lời được khách ngay cả khi không có outbound rule nào. Thứ nó không làm được khi thiếu outbound rule là tự mở kết nối ra ngoài, chẳng hạn để tải một gói phần mềm.

Network ACL là lớp firewall còn lại, canh cả một subnet thay vì một máy. Nó **stateless**: không nhớ ai cả, nên phải cho phép lưu lượng ở cả hai chiều. Nó cũng là lớp duy nhất trong hai lớp biết nói "không".

![Request đi qua network ACL, rồi security group, rồi tới server; chiều trả lời được security group nhớ, nhưng bị network ACL kiểm tra lại](/assets/images/aws/request-path.svg)

| | Security group | Network ACL |
|---|---|---|
| Bảo vệ | Một máy (card mạng của máy đó) | Cả một subnet |
| Trí nhớ | Stateful: chiều trả lời tự được phép | Stateless: phải mở cả hai chiều |
| Loại rule | Chỉ có allow | Có allow và deny |
| Cách xét | Xét tất cả rule cùng lúc | Theo số thứ tự, khớp rule nào trước thì dùng rule đó |

> **Cần chặn đúng một địa chỉ IP?** Security group không làm được, vì nó không có rule deny. Chỉ riêng câu này đã trả lời được cả một họ câu hỏi thi.
{: .callout .callout-key}

## Khởi tạo máy: những lựa chọn nhỏ mà quan trọng

Tạo EC2 trông như điền một tờ đơn, nhưng mỗi ô là một khái niệm. **AMI** là ảnh đĩa mà server dùng để khởi động. **Instance type** là lượng CPU và bộ nhớ bạn thuê. **Key pair** được chia làm hai nửa: AWS đặt nửa public lên server, còn bạn tải nửa private về đúng một lần. Làm mất thì AWS cũng không có bản khác để đưa lại.

Tiếp theo là **user data**, một đoạn script mà theo mặc định chỉ chạy ở lần khởi động đầu tiên, dưới quyền root. Đoạn dưới đây biến một máy Linux trống thành web server:

```bash
#!/bin/bash
dnf install -y httpd
echo "<h1>Hello from EC2</h1>" > /var/www/html/index.html
systemctl enable --now httpd
```

Cách này tiện, nhưng máy mới nào cũng phải cài lại từ đầu. Nếu cần server sẵn sàng nhanh, đáp án quen thuộc là làm phần chậm đúng một lần, lưu kết quả thành custom AMI (hay được gọi là golden AMI), rồi khởi tạo máy từ đó.

Có một bất ngờ do chính tôi gây ra. Đề bài yêu cầu `us-east-1`, còn server của tôi lại nằm ở Mumbai, `ap-south-1`. Không có gì hỏng cả, nhưng security group, key pair và AMI đều thuộc về một region, nên tài nguyên tưởng như biến mất thường chỉ đang nằm ở region khác. IAM thì khác: nó là dịch vụ toàn cầu, nên role vẫn dùng được bình thường.

## Kết nối, và cái lỗi tôi tự chuốc lấy

Lần SSH đầu tiên của tôi thất bại với một cảnh báo rất to về file private key không được bảo vệ. Thông báo nói về quyền truy cập, nên tôi cứ nhìn vào quyền truy cập. Vấn đề thật đơn giản hơn: tôi đưa cho `-i` đường dẫn của một thư mục, thay vì file key nằm trong đó.

```powershell
# Sai: đây là thư mục
ssh -i "D:\learning" ec2-user@PUBLIC_IP

# Đúng: đây là file key
ssh -i "C:\path\to\saa-key.pem" ec2-user@PUBLIC_IP
```

SSH đúng là đòi hỏi không ai khác đọc được private key của bạn, nên trên Windows có thể bạn còn phải siết quyền của file bằng `icacls`. Chỉ cần nhớ chạy nó trên file key, đừng bao giờ chạy trên cả thư mục.

Bản thân kiểu lỗi kết nối đã là một manh mối. Giờ tôi luôn nhớ trong đầu bảng nhỏ này:

| Hiện tượng | Nên xem chỗ nào trước |
|---|---|
| Treo một lúc rồi timeout | Mạng: security group, network ACL, route, hoặc sai IP |
| Connection refused | Đã tới được server, nhưng không có gì lắng nghe ở port đó |
| Permission denied (publickey) | Mạng ổn: sai key hoặc sai username |

> **Timeout thì nghi mạng, refused thì nghi server.** Security group lặng lẽ bỏ qua lưu lượng không được phép, nên thiếu một rule sẽ trông như chờ mãi không xong chứ không hiện thành lỗi.
{: .callout .callout-tip}

## IAM role: tấm thẻ thay cho mật khẩu

Nếu chỉ được giữ lại một phần của bài lab, tôi sẽ giữ phần này. Một server mới không có quyền đụng tới S3, và `aws s3 ls` dừng lại với lời phàn nàn là thiếu credentials. Cách sửa hấp dẫn nhất là chạy `aws configure` rồi dán access key vào. Nó chạy được, và nó là đáp án sai: giờ có một bí mật dài hạn nằm trên ổ đĩa, chờ bị sao chép, bị lộ hoặc bị bỏ quên.

Role là tấm thẻ mà server đeo thay cho cái đó. Nó có hai nửa. **Trust policy** nói ai được đeo thẻ, ở đây là dịch vụ EC2. **Permissions policy** nói thẻ mở được cửa nào, ở đây là S3. Server lấy credentials tạm thời từ instance metadata service, và AWS thay chúng trước khi hết hạn. AWS CLI và các SDK tự tìm thấy chúng.

![IAM role tới máy qua instance profile; máy lấy credentials tạm thời từ metadata service rồi dùng chúng để gọi S3](/assets/images/aws/iam-role-flow.svg)

Tôi cũng mất vài phút ở đây. Tạo role xong, tôi ngồi ở trang IAM tìm nút "Next" để gắn nó vào máy. Không có nút đó. Bạn tạo role trong IAM, nhưng phải gắn từ phía EC2, ở **Actions → Security → Modify IAM role**. Ở phía sau, role được chuyển đến máy qua một lớp vỏ tên là **instance profile**, do console tạo sẵn cho bạn. Mỗi máy chỉ có một role tại một thời điểm, và bạn đổi được mà không cần khởi động lại.

Muốn biết server đang đeo thẻ nào thì cứ hỏi nó:

```bash
aws sts get-caller-identity
aws s3 ls
```

> **`AmazonS3FullAccess` chỉ là lối tắt cho bài lab.** Nó cho phép đọc, ghi và xóa ở mọi bucket trong tài khoản. Khi làm thật, chỉ cấp đúng những thao tác và đúng bucket mà ứng dụng cần.
{: .callout .callout-warn}

## Dọn dẹp: stop không phải là terminate

Stop một máy giống như đóng cửa tiệm qua đêm. Bạn không còn trả tiền cho phần tính toán, nhưng ổ đĩa (EBS volume) vẫn còn đó và vẫn tốn tiền. Khi bật lại, địa chỉ IP public được cấp tự động thường đã đổi. Nếu địa chỉ phải giữ nguyên, bạn cần Elastic IP, hoặc tốt hơn là một tên miền trỏ vào load balancer.

Terminate là đập luôn cửa tiệm. Máy mất hẳn, và theo mặc định root volume cũng mất theo. Những ổ đĩa bạn tự gắn thêm thì thường ở lại và tiếp tục tốn tiền. Vì vậy bước cuối của tôi là nhìn vào trang Volumes, chứ không chỉ nhìn chữ "Terminated".

![Stop giữ lại ổ đĩa và bật lại được; terminate mặc định xóa root volume và không hoàn tác được](/assets/images/aws/stop-vs-terminate.svg)

## Tám câu hỏi theo phong cách đề thi

Tôi tự viết những câu này để luyện đúng định dạng. Đây không phải câu hỏi thật trong đề. Đề thi bằng tiếng Anh, nên tôi giữ lại vài cụm từ khóa gốc. Hãy thử trả lời trước khi mở lời giải, và tìm cụm từ quyết định trong tình huống.

### Câu 1: Truy cập S3 từ EC2

Một ứng dụng chạy trên các máy Amazon EC2 cần đọc object từ một bucket S3. Đội bảo mật cấm lưu credentials dài hạn (long-term credentials) trên server. Giải pháp nào AN TOÀN NHẤT (MOST secure)?

- **A.** Tạo IAM user và lưu access key trong file cấu hình trên từng máy.
- **B.** Tạo IAM role có quyền đọc bucket và gắn vào các máy.
- **C.** Lưu access key trong user data của máy.
- **D.** Để bucket ở chế độ public và giới hạn truy cập bằng tên object.

<details markdown="1">
<summary>Đáp án và giải thích</summary>

**B.** Cụm từ quyết định là "cấm credentials dài hạn". Role cung cấp credentials tạm thời và tự động xoay vòng. A và C đều để key vĩnh viễn trên server, và user data có thể đọc được ngay từ trong máy. D phơi dữ liệu ra cho tất cả mọi người.

</details>

### Câu 2: Chặn kẻ tấn công

Một web server công khai đang nhận request độc hại từ một địa chỉ IP duy nhất. Security group của server cho phép HTTP từ `0.0.0.0/0`. Kiến trúc sư cần chặn địa chỉ đó mà vẫn giữ trang web hoạt động với mọi người khác. Nên làm gì?

- **A.** Thêm rule deny cho địa chỉ đó vào security group.
- **B.** Xóa các outbound rule của security group.
- **C.** Thêm rule deny chiều vào cho địa chỉ đó ở network ACL của subnet, với số thứ tự nhỏ hơn rule allow.
- **D.** Chuyển máy sang private subnet.

<details markdown="1">
<summary>Đáp án và giải thích</summary>

**C.** Security group không có rule deny nên loại A. Network ACL thì có, và được xét theo số thứ tự, nên rule deny phải đứng trước rule allow. B không ngăn được request đi vào, còn D khiến không ai vào được trang web nữa.

</details>

### Câu 3: Trang web tải mãi không xong

Một công ty tạo máy EC2 có IP public, nằm trong public subnet dùng network ACL mặc định. Quản trị viên kết nối SSH được và xác nhận web server đang chạy ở port 80. Trình duyệt bị timeout khi mở trang. Nguyên nhân nào CÓ KHẢ NĂNG NHẤT (MOST likely)?

- **A.** Security group thiếu outbound rule cho port 80.
- **B.** Security group thiếu inbound rule cho port 80.
- **C.** Máy không có IAM role.
- **D.** Key pair không hợp lệ với HTTP.

<details markdown="1">
<summary>Đáp án và giải thích</summary>

**B.** SSH chạy được, nên route và IP public đều ổn. Timeout gợi ý rằng lưu lượng bị bỏ qua. A là cái bẫy: security group là stateful, nên chiều trả lời không cần outbound rule. IAM role kiểm soát lời gọi tới dịch vụ AWS chứ không phải khách vào trang web, còn key pair không liên quan gì tới HTTP.

</details>

### Câu 4: Địa chỉ cứ thay đổi

Một đối tác chỉ cho phép lưu lượng từ một địa chỉ IP cố định. Ứng dụng của công ty chạy trên một máy EC2, tắt mỗi tối và bật lại mỗi sáng. Đối tác báo rằng ngày nào kết nối cũng hỏng. Giải pháp nào TỐN ÍT CÔNG VẬN HÀNH NHẤT (LEAST operational effort)?

- **A.** Cấp phát một Elastic IP và gắn vào máy.
- **B.** Mỗi sáng gửi địa chỉ mới cho đối tác.
- **C.** Chọn instance type lớn hơn.
- **D.** Khởi động lại máy thay vì kết nối lại.

<details markdown="1">
<summary>Đáp án và giải thích</summary>

**A.** IP public cấp tự động sẽ bị thu hồi khi máy stop. Elastic IP thì ở lại với tài khoản cho tới khi bạn trả lại. B làm được nhưng là việc tay chân mỗi ngày, bị loại bởi "ít công vận hành nhất". C và D không giải quyết việc IP thay đổi. Nhớ thêm rằng AWS tính phí địa chỉ IPv4 public, kể cả Elastic IP trên máy đang stop.

</details>

### Câu 5: Bảo vệ tầng database

Các web server trong một Auto Scaling group kết nối tới database MySQL chạy trên EC2. Địa chỉ IP của web server thay đổi mỗi khi group co giãn. Chỉ web server được phép vào database ở port 3306. Kiến trúc sư nên cấu hình gì?

- **A.** Inbound rule trên security group của database, cho phép port 3306 từ `0.0.0.0/0`.
- **B.** Inbound rule liệt kê IP hiện tại của từng web server.
- **C.** Inbound rule cho phép port 3306 từ security group của web server.
- **D.** Outbound rule trên security group của database, cho phép port 3306.

<details markdown="1">
<summary>Đáp án và giải thích</summary>

**C.** Rule của security group có thể dùng một security group khác làm nguồn. Máy nào gia nhập nhóm web cũng tự động được phép, dù địa chỉ có đổi bao nhiêu lần. A mở cho tất cả mọi người, B hỏng ngay lần co giãn tiếp theo, còn D kiểm soát sai chiều.

</details>

### Câu 6: Quản trị mà không cần port 22

Một công ty cần cho quản trị viên truy cập shell vào các máy EC2 trong private subnet. Chính sách cấm mở port chiều vào, cấm bastion host và cấm quản lý SSH key. Giải pháp nào đáp ứng yêu cầu?

- **A.** Mở port 22 cho dải IP của văn phòng công ty.
- **B.** Dùng AWS Systems Manager Session Manager, kèm instance role có quyền cần thiết.
- **C.** Đặt một key pair dùng chung lên mọi máy.
- **D.** Gán Elastic IP cho từng máy.

<details markdown="1">
<summary>Đáp án và giải thích</summary>

**B.** Với Session Manager, một agent trên máy tự kết nối ra Systems Manager, nên không cần port chiều vào hay key. Bù lại, máy phải có agent, role phù hợp và đường đi tới dịch vụ, ví dụ NAT gateway hoặc VPC endpoint. A mở port, C vẫn dựa vào key, còn D chỉ thêm một địa chỉ public.

</details>

### Câu 7: Server khởi động quá chậm

Một Auto Scaling group tạo các máy cài phần mềm bằng user data. Việc cài đặt mất 12 phút, nên khi lưu lượng tăng vọt thì máy mới đến quá muộn. Phần mềm hiếm khi thay đổi. Làm sao để giảm thời gian khởi tạo?

- **A.** Tạo custom AMI đã cài sẵn phần mềm và dùng nó trong launch template.
- **B.** Chuyển các lệnh cài đặt sang một script user data dài hơn.
- **C.** Gắn IAM role có quyền quản trị viên.
- **D.** Thêm inbound rule vào security group.

<details markdown="1">
<summary>Đáp án và giải thích</summary>

**A.** "Phần mềm hiếm khi thay đổi" là gợi ý: làm phần chậm một lần rồi dùng lại image. User data vẫn hữu ích cho những thiết lập nhỏ khác nhau lúc khởi tạo. B giữ nguyên bước chậm, còn C và D không ảnh hưởng gì tới thời gian cài đặt.

</details>

### Câu 8: Giữ dữ liệu sau khi terminate

Một nhóm lưu kết quả phân tích trên root EBS volume của máy EC2. Máy sắp bị terminate, nhưng phải giữ lại volume. Máy đang dùng thiết lập mặc định. Nhóm cần làm gì trước khi terminate?

- **A.** Không cần làm gì, vì root volume luôn được giữ lại.
- **B.** Đặt thuộc tính `DeleteOnTermination` của root volume thành `false`.
- **C.** Gắn một Elastic IP.
- **D.** Gỡ IAM role khỏi máy.

<details markdown="1">
<summary>Đáp án và giải thích</summary>

**B.** Theo mặc định, root volume bị xóa cùng với máy. Đổi thuộc tính này sẽ giữ nó lại. A nói ngược với mặc định, còn C và D không ảnh hưởng tới lưu trữ. Tạo snapshot cũng là cách sao lưu hợp lý, nhưng câu hỏi yêu cầu giữ chính volume đó.

</details>

## Giờ tôi đọc những câu này thế nào

Thường có hai hoặc ba phương án dễ loại, và hai phương án cuối chỉ khác nhau ở vài từ trong tình huống. Đây là những cụm tôi bắt đầu gạch chân:

| Khi đề nói | Hãy nghĩ tới |
|---|---|
| "No long-term credentials" trên EC2 | IAM role |
| "Block a specific IP address" | Rule deny của network ACL |
| "Timeout" trên máy public | Inbound rule của security group trước tiên |
| "Only the web tier may connect" | Dùng security group làm nguồn |
| "No open ports, no SSH keys" | Session Manager |
| "Reduce launch time" | Custom AMI |
| "Fixed public IP address" | Elastic IP |

Điều đọng lại với tôi là làm bài lab tốn ít thời gian hơn hiểu nó. Bấm nút giúp tôi biết mọi thứ nằm ở đâu; bị kẹt mới giúp tôi biết vì sao chúng ở đó. Bài sau tôi sẽ tiếp tục làm hỏng thêm vài thứ nữa.

Để nhớ lâu hơn, tôi đã biến những ý này thành [ba trò chơi nhỏ](/play/aws-saa/).

</div>
