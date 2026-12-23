/* ==========================================================================
   AWS SAA recall games (/play/aws-saa/)
     1. Gatekeeper     — predict what happens to a request, then watch it travel
     2. Keyword hunter — find the phrase that decides the question, then answer
     3. Recall cards   — answer from memory first; Leitner boxes pick the next day
   Progress stays in this browser (localStorage). No dependencies.
   To add content, edit HUNTS and CARDS: every text is an [en, vi] pair.
   ========================================================================== */
(function () {
  "use strict";

  var root = document.documentElement;
  var KEY = "vile-aws-saa";
  var DAY = 86400000;
  var STEPS = [0, 1, 3, 7, 14, 30];           // days until a card in box N returns

  function T(pair) { return root.getAttribute("data-lang") === "vi" ? pair[1] : pair[0]; }
  function $(s, c) { return (c || document).querySelector(s); }
  function pick(a) { return a[Math.floor(Math.random() * a.length)]; }
  function shuffle(a) {
    a = a.slice();
    for (var i = a.length - 1; i > 0; i--) { var j = Math.floor(Math.random() * (i + 1)), x = a[i]; a[i] = a[j]; a[j] = x; }
    return a;
  }

  var state = { best: 0, cards: {} };
  try {
    var saved = JSON.parse(localStorage.getItem(KEY));
    if (saved && typeof saved === "object") state = { best: +saved.best || 0, cards: saved.cards && typeof saved.cards === "object" ? saved.cards : {} };
  } catch (e) {}
  function save() { try { localStorage.setItem(KEY, JSON.stringify(state)); } catch (e) {} }

  /* ======================================================== 1. GATEKEEPER */
  var gate = { sc: null, guess: null, streak: 0 };
  var OUTCOMES = {
    ok: ["It works", "Kết nối được"],
    timeout: ["Timeout", "Timeout"],
    refused: ["Connection refused", "Connection refused"]
  };

  function naclVerdict(rules, ip, port) {
    var sorted = rules.slice().sort(function (a, b) { return a.n - b.n; });
    for (var i = 0; i < sorted.length; i++) {
      var r = sorted[i];
      if ((r.src === "0.0.0.0/0" || r.src === ip + "/32") && (r.port === "all" || r.port === port)) return r;
    }
    return { n: "*", deny: true };
  }

  function solve(s) {
    var inn = naclVerdict(s.naclIn, s.ip, s.port);
    if (inn.deny) return { out: "timeout", stop: 1, why: [
      "Network ACL rule " + inn.n + " matches first and denies the request. Rules are read in number order, and the traffic is dropped silently.",
      "Rule " + inn.n + " của network ACL khớp trước và chặn request. Rule được xét theo số thứ tự, và lưu lượng bị bỏ qua trong im lặng."] };
    if (s.sg.indexOf(s.port) < 0) return { out: "timeout", stop: 2, why: [
      "The security group has no inbound rule for port " + s.port + ". Anything not allowed is dropped silently, so the client just waits.",
      "Security group không có inbound rule cho port " + s.port + ". Thứ gì không được cho phép sẽ bị bỏ qua trong im lặng, nên phía khách cứ chờ mãi."] };
    if (!s.up) return { out: "refused", stop: 3, why: [
      "Both guards let the request in, but nothing is listening on port " + s.port + ". The server itself answers “no”.",
      "Cả hai lớp bảo vệ đều cho qua, nhưng không có gì lắng nghe ở port " + s.port + ". Chính server trả lời “không”."] };
    if (!s.naclOut) return { out: "timeout", stop: 4, why: [
      "The request arrived, but the reply was blocked. A network ACL is stateless, so replies need an outbound rule for ephemeral ports (1024–65535).",
      "Request đã tới nơi, nhưng câu trả lời bị chặn. Network ACL là stateless, nên chiều trả lời cần outbound rule cho ephemeral port (1024–65535)."] };
    return { out: "ok", stop: 5, why: s.sgOut
      ? ["Every guard allows it and the server is listening.", "Lớp bảo vệ nào cũng cho qua và server đang lắng nghe."]
      : ["It works even with no outbound rule in the security group. It is stateful, so the reply to an allowed request is automatic.",
         "Vẫn chạy dù security group không có outbound rule nào. Nó là stateful, nên câu trả lời cho request hợp lệ tự được phép đi ra."] };
  }

  function makeGate() {
    var want = pick(["ok", "ok", "naclIn", "sg", "down", "naclOut", "order"]);
    var port = pick([80, 80, 22]), ip = pick(["203.0.113.7", "198.51.100.24"]);
    var s = { ip: ip, port: port, sg: [80, 22], sgOut: Math.random() < 0.5, up: true, naclOut: true,
              naclIn: [{ n: 100, src: "0.0.0.0/0", port: "all" }] };
    if (want === "naclIn") s.naclIn.push({ n: 90, src: ip + "/32", port: "all", deny: true });
    if (want === "order") s.naclIn.push({ n: 110, src: ip + "/32", port: "all", deny: true });   // too late: 100 already allowed it
    if (want === "sg") s.sg = [port === 80 ? 22 : 80];
    if (want === "down") s.up = false;
    if (want === "naclOut") s.naclOut = false;
    s.naclIn.sort(function (a, b) { return a.n - b.n; });
    return s;
  }

  function renderGate() {
    var el = $("[data-gate]"), s = gate.sc || (gate.sc = makeGate()), done = gate.guess !== null, a = solve(s);
    var allow = T(["ALLOW", "ALLOW"]), deny = T(["DENY", "DENY"]);
    function cls(i) { return !done ? "" : i < a.stop ? " is-pass" : i === a.stop ? " is-stop" : ""; }
    var nIn = s.naclIn.map(function (r) {
      return "<li><b>" + r.n + "</b> " + (r.deny ? '<i class="ag-no">' + deny + "</i>" : '<i class="ag-yes">' + allow + "</i>") + " " + r.src + "</li>";
    }).join("");
    el.innerHTML =
      '<p class="ag-ask">' + T([
        "A client at <code>" + s.ip + "</code> connects to port <code>" + s.port + "</code>. What will it see?",
        "Khách ở <code>" + s.ip + "</code> kết nối tới port <code>" + s.port + "</code>. Họ sẽ thấy gì?"]) + "</p>" +
      '<ol class="ag-path">' +
        '<li class="ag-stop' + cls(1) + '"><h3>Network ACL</h3><p>' + T(["Inbound", "Chiều vào"]) + "</p><ul>" + nIn + "</ul></li>" +
        '<li class="ag-stop' + cls(2) + '"><h3>Security group</h3><p>' + T(["Inbound", "Chiều vào"]) + "</p><ul>" +
          s.sg.map(function (p) { return "<li><i class=\"ag-yes\">" + allow + "</i> port " + p + "</li>"; }).join("") +
          "</ul><p>" + T(["Outbound", "Chiều ra"]) + "</p><ul><li>" + (s.sgOut ? '<i class="ag-yes">' + allow + "</i> " + T(["all", "tất cả"]) : T(["no rules", "không có rule"])) + "</li></ul></li>" +
        '<li class="ag-stop' + cls(3) + '"><h3>EC2</h3><p>' + T(["Service on port ", "Dịch vụ ở port "]) + s.port + "</p><ul><li>" +
          (s.up ? '<i class="ag-yes">' + T(["running", "đang chạy"]) + "</i>" : '<i class="ag-no">' + T(["not running", "không chạy"]) + "</i>") + "</li></ul></li>" +
        '<li class="ag-stop' + cls(4) + '"><h3>Network ACL</h3><p>' + T(["Outbound (reply)", "Chiều ra (trả lời)"]) + "</p><ul><li>" +
          (s.naclOut ? '<i class="ag-yes">' + allow + "</i> 1024–65535" : '<i class="ag-yes">' + allow + "</i> " + T(["port 443 only", "chỉ port 443"])) + "</li></ul></li>" +
      "</ol>" +
      '<div class="ag-row">' + Object.keys(OUTCOMES).map(function (k) {
        var c = done ? (k === a.out ? " is-right" : k === gate.guess ? " is-wrong" : "") : "";
        return '<button type="button" class="ag-opt' + c + '" data-guess="' + k + '"' + (done ? " disabled" : "") + ">" + T(OUTCOMES[k]) + "</button>";
      }).join("") + "</div>" +
      '<div aria-live="polite">' + (done ? verdict(gate.guess === a.out, T(a.why)) : "") + "</div>" +
      '<div class="ag-row ag-foot">' + (done ? '<button type="button" class="lab-btn" data-gate-next>' + T(["Next request", "Request tiếp theo"]) + "</button>" : "") +
        '<span class="ag-score">' + T(["Streak ", "Chuỗi đúng "]) + "<b>" + gate.streak + "</b> · " + T(["best ", "cao nhất "]) + "<b>" + state.best + "</b></span></div>";
  }

  function verdict(ok, text) {
    return '<p class="ag-verdict ' + (ok ? "is-ok" : "is-bad") + '"><strong>' + (ok ? T(["Correct. ", "Đúng rồi. "]) : T(["Not quite. ", "Chưa đúng. "])) + "</strong>" + text + "</p>";
  }

  /* ==================================================== 2. KEYWORD HUNTER
     q: text with phrases in [brackets]; key: index of the deciding phrase;
     o: options, the first one is correct (they are shuffled on screen).    */
  var HUNTS = [
    { q: ["An application [on EC2] uploads [daily reports] to S3. Security policy forbids [storing long-term credentials] on servers.",
          "Một ứng dụng [trên EC2] tải [báo cáo hằng ngày] lên S3. Chính sách bảo mật cấm [lưu credentials dài hạn] trên server."], key: 2,
      o: [["Attach an IAM role to the instance", "Gắn IAM role vào máy"], ["Put access keys in user data", "Đặt access key trong user data"], ["Create an IAM user per server", "Tạo một IAM user cho mỗi server"]],
      w: ["A role gives the instance temporary credentials that rotate automatically.", "Role cấp cho máy credentials tạm thời, tự động xoay vòng."] },
    { q: ["A [public website] is attacked by [one specific IP address]. Everyone else must [keep access].",
          "Một [trang web công khai] bị tấn công từ [một địa chỉ IP cụ thể]. Mọi người khác vẫn phải [truy cập được]."], key: 1,
      o: [["Network ACL deny rule", "Rule deny ở network ACL"], ["Security group deny rule", "Rule deny ở security group"], ["Remove the internet gateway", "Gỡ internet gateway"]],
      w: ["Security groups have no deny rules. Network ACLs do.", "Security group không có rule deny. Network ACL thì có."] },
    { q: ["Administrators need [shell access] to [Linux servers]. The company allows [no inbound ports and no SSH keys].",
          "Quản trị viên cần [truy cập shell] vào các [server Linux]. Công ty [không cho mở port chiều vào và không dùng SSH key]."], key: 2,
      o: [["Systems Manager Session Manager", "Systems Manager Session Manager"], ["A bastion host", "Một bastion host"], ["EC2 key pairs in S3", "Lưu key pair của EC2 trong S3"]],
      w: ["The agent on the instance connects outward, so nothing has to be opened inward.", "Agent trên máy tự kết nối ra ngoài, nên không cần mở gì ở chiều vào."] },
    { q: ["An [Auto Scaling group] serves a shop. New servers [need 15 minutes to install software], which [rarely changes].",
          "Một [Auto Scaling group] phục vụ cửa hàng. Server mới [mất 15 phút để cài phần mềm], mà phần mềm này [hiếm khi thay đổi]."], key: 1,
      o: [["Launch from a custom AMI", "Khởi tạo từ custom AMI"], ["Write a longer user data script", "Viết script user data dài hơn"], ["Use an Elastic IP", "Dùng Elastic IP"]],
      w: ["Do the slow installation once, save it as an image, and launch from that.", "Làm phần cài đặt chậm một lần, lưu thành image, rồi khởi tạo từ đó."] },
    { q: ["A [MySQL database on EC2] must accept traffic [only from the web servers], which run in [the same VPC] and scale up and down.",
          "Một [database MySQL trên EC2] chỉ được nhận lưu lượng [từ các web server], vốn nằm [cùng VPC] và co giãn liên tục."], key: 1,
      o: [["Use the web tier's security group as the source", "Dùng security group của tầng web làm nguồn"], ["List every web server IP", "Liệt kê IP của từng web server"], ["Allow 0.0.0.0/0 on port 3306", "Cho phép 0.0.0.0/0 ở port 3306"]],
      w: ["A security group can be the source of a rule, so new servers are allowed automatically.", "Security group có thể làm nguồn cho rule, nên server mới tự động được phép."] },
    { q: ["A [single EC2 instance] is [stopped every night]. A partner's firewall accepts only [one fixed public IP].",
          "[Một máy EC2] bị [tắt mỗi tối]. Firewall của đối tác chỉ chấp nhận [một IP public cố định]."], key: 2,
      o: [["Associate an Elastic IP", "Gắn một Elastic IP"], ["Choose a larger instance", "Chọn máy lớn hơn"], ["Use a second key pair", "Dùng thêm một key pair"]],
      w: ["An auto-assigned public IP is released on stop. An Elastic IP stays yours.", "IP public cấp tự động bị thu hồi khi stop. Elastic IP thì vẫn là của bạn."] }
  ];
  var hunt = { order: [], i: 0, found: null, tries: 0, opts: [], ans: null };

  function nextHunt() {
    if (!hunt.order.length || hunt.i >= hunt.order.length - 1) { hunt.order = shuffle(HUNTS.map(function (_, i) { return i; })); hunt.i = 0; } else hunt.i++;
    hunt.found = null; hunt.tries = 0; hunt.ans = null; hunt.missed = {};
    hunt.opts = shuffle([0, 1, 2]);
  }

  function renderHunt() {
    var el = $("[data-hunt]"), h = HUNTS[hunt.order[hunt.i]], n = -1, found = hunt.found !== null, done = hunt.ans !== null;
    var text = T(h.q).replace(/\[([^\]]+)\]/g, function (_, p) {
      n++;
      var c = found && n === h.key ? " is-right" : hunt.missed[n] ? " is-wrong" : "";
      return '<button type="button" class="ag-phrase' + c + '" data-phrase="' + n + '"' + (found || hunt.missed[n] ? " disabled" : "") + ">" + p + "</button>";
    });
    el.innerHTML =
      '<p class="ag-step">' + (found ? T(["Step 2: choose the solution", "Bước 2: chọn giải pháp"]) : T(["Step 1: tap the phrase that decides the answer", "Bước 1: bấm vào cụm từ quyết định đáp án"])) + "</p>" +
      '<p class="ag-scenario">' + text + "</p>" +
      '<div aria-live="polite">' + (!found && hunt.tries ? '<p class="ag-verdict is-bad">' + T([
        "That describes the situation, but it doesn't rule any option out. Try another phrase.",
        "Cụm đó mô tả bối cảnh, nhưng không loại được phương án nào. Thử cụm khác nhé."]) + "</p>" : "") + "</div>" +
      (found ? '<div class="ag-row ag-col">' + hunt.opts.map(function (o) {
        var c = done ? (o === 0 ? " is-right" : o === hunt.ans ? " is-wrong" : "") : "";
        return '<button type="button" class="ag-opt' + c + '" data-answer="' + o + '"' + (done ? " disabled" : "") + ">" + T(h.o[o]) + "</button>";
      }).join("") + "</div>" : "") +
      '<div aria-live="polite">' + (done ? verdict(hunt.ans === 0, T(h.w)) : "") + "</div>" +
      '<div class="ag-row ag-foot">' + (done ? '<button type="button" class="lab-btn" data-hunt-next>' + T(["Next scenario", "Tình huống tiếp theo"]) + "</button>" : "") +
        '<span class="ag-score">' + (hunt.i + 1) + " / " + HUNTS.length + "</span></div>";
  }

  /* ====================================================== 3. RECALL CARDS
     The id is the storage key: keep it when you reword a card.             */
  var CARDS = [
    { id: "sg-stateful", q: ["What does “stateful” mean for a security group?", "“Stateful” nghĩa là gì với security group?"],
      a: ["Replies to allowed traffic are allowed automatically, whatever the rules in the other direction say.", "Câu trả lời cho lưu lượng đã được phép sẽ tự được phép, bất kể rule ở chiều kia."] },
    { id: "sg-vs-nacl", q: ["Name three differences between a security group and a network ACL.", "Kể ba điểm khác nhau giữa security group và network ACL."],
      a: ["Instance level vs subnet level. Stateful vs stateless. Allow only vs allow and deny (read in number order).", "Mức máy so với mức subnet. Stateful so với stateless. Chỉ allow so với allow và deny (xét theo số thứ tự)."] },
    { id: "ephemeral", q: ["Why does a custom network ACL need an outbound rule for ports 1024–65535?", "Vì sao network ACL tự tạo cần outbound rule cho port 1024–65535?"],
      a: ["It is stateless, and replies go back to the client's temporary (ephemeral) port.", "Vì nó stateless, và câu trả lời đi về port tạm thời (ephemeral) của khách."] },
    { id: "timeout-refused", q: ["Timeout or connection refused: what does each one tell you?", "Timeout và connection refused, mỗi lỗi cho bạn biết điều gì?"],
      a: ["Timeout: traffic was probably dropped on the way. Refused: the server was reached, but nothing listens on that port.", "Timeout: lưu lượng có lẽ đã bị bỏ qua trên đường đi. Refused: đã tới server, nhưng không có gì lắng nghe ở port đó."] },
    { id: "role-why", q: ["Why is an IAM role safer than access keys on an EC2 instance?", "Vì sao IAM role an toàn hơn access key trên máy EC2?"],
      a: ["No long-term secret is stored. The instance gets temporary credentials that AWS rotates automatically.", "Không phải lưu bí mật dài hạn. Máy nhận credentials tạm thời, được AWS tự động xoay vòng."] },
    { id: "role-halves", q: ["What are the two policies of a role, and what does each one decide?", "Role có hai loại policy nào, mỗi loại quyết định điều gì?"],
      a: ["Trust policy: who may assume the role. Permissions policy: what the role may do.", "Trust policy: ai được nhận role. Permissions policy: role được làm gì."] },
    { id: "instance-profile", q: ["What is an instance profile?", "Instance profile là gì?"],
      a: ["The container that delivers an IAM role to an EC2 instance. The console creates it for you.", "Lớp vỏ dùng để đưa IAM role tới máy EC2. Console tạo sẵn nó cho bạn."] },
    { id: "user-data", q: ["When does user data run by default, and as which user?", "Mặc định user data chạy lúc nào, dưới quyền ai?"],
      a: ["Only on the first boot, as root.", "Chỉ ở lần khởi động đầu tiên, dưới quyền root."] },
    { id: "golden-ami", q: ["Instances take too long to install software at launch. What do you do?", "Máy mất quá lâu để cài phần mềm lúc khởi tạo. Bạn làm gì?"],
      a: ["Install once, save a custom (golden) AMI, and launch from it.", "Cài một lần, lưu thành custom AMI (golden AMI), rồi khởi tạo từ đó."] },
    { id: "public-ip", q: ["What happens to an auto-assigned public IP when you stop and start an instance?", "IP public cấp tự động sẽ ra sao khi bạn stop rồi start máy?"],
      a: ["It is released, and the instance usually gets a different one. An Elastic IP stays the same.", "Nó bị thu hồi, và máy thường nhận IP khác. Elastic IP thì giữ nguyên."] },
    { id: "stop-cost", q: ["You stop an instance. What do you still pay for?", "Bạn stop một máy. Bạn vẫn phải trả tiền cho thứ gì?"],
      a: ["Its EBS volumes, and any Elastic IP. Not the compute time.", "Các EBS volume của nó, và Elastic IP nếu có. Không trả tiền thời gian tính toán."] },
    { id: "delete-on-term", q: ["Which attribute decides whether the root volume survives termination, and what is its default?", "Thuộc tính nào quyết định root volume có còn sau khi terminate, và mặc định ra sao?"],
      a: ["DeleteOnTermination. For the root volume it is true by default, so the volume is deleted.", "DeleteOnTermination. Với root volume, mặc định là true, tức volume bị xóa."] },
    { id: "sg-source", q: ["How do you allow only the web tier to reach a database when IPs keep changing?", "Làm sao chỉ cho tầng web vào database khi IP liên tục thay đổi?"],
      a: ["In the database's inbound rule, use the web tier's security group as the source.", "Trong inbound rule của database, dùng security group của tầng web làm nguồn."] },
    { id: "session-manager", q: ["How can you open a shell on an instance with no inbound port and no SSH key?", "Làm sao mở shell trên máy mà không có port chiều vào và không có SSH key?"],
      a: ["Systems Manager Session Manager. The instance needs the agent, a role, and a path to the service.", "Systems Manager Session Manager. Máy cần có agent, role, và đường đi tới dịch vụ."] },
    { id: "scope", q: ["Which are regional and which is global: key pair, AMI, security group, IAM role?", "Cái nào theo region, cái nào toàn cầu: key pair, AMI, security group, IAM role?"],
      a: ["Key pairs, AMIs and security groups belong to a region. IAM roles are global.", "Key pair, AMI và security group thuộc về một region. IAM role là toàn cầu."] }
  ];
  var cards = { cur: null, shown: false, extra: false };

  function rec(id) {
    var r = state.cards[id];
    return r && typeof r === "object" ? { box: Math.max(0, Math.min(5, +r.box || 0)), due: +r.due || 0 } : { box: 0, due: 0 };
  }
  function dueCards() { var now = Date.now(); return CARDS.filter(function (c) { return rec(c.id).due <= now; }); }
  function nextCard() {
    var pool = cards.extra ? CARDS : dueCards();
    var others = pool.filter(function (c) { return c !== cards.cur; });
    cards.cur = (others.length ? pick(others) : pool[0]) || null;
    cards.shown = false;
  }

  function renderCards() {
    var el = $("[data-cards]"), due = dueCards().length, c = cards.cur;
    var kept = $("[data-card-text]", el), typed = kept ? kept.value : "";
    var known = CARDS.filter(function (x) { return rec(x.id).box >= 3; }).length;
    var foot = '<div class="ag-row ag-foot"><span class="ag-score">' + T(["Due now ", "Cần ôn "]) + "<b>" + due + "</b> · " +
      T(["well known ", "đã thuộc "]) + "<b>" + known + "</b> / " + CARDS.length + '</span><button type="button" class="ag-link" data-card-reset>' + T(["Reset progress", "Xóa tiến độ"]) + "</button></div>";
    if (!c) {
      var next = Math.min.apply(null, CARDS.map(function (x) { return rec(x.id).due; }));
      var days = Math.max(1, Math.ceil((next - Date.now()) / DAY));
      el.innerHTML = '<p class="ag-verdict is-ok"><strong>' + T(["Nothing left for now. ", "Hết thẻ cần ôn rồi. "]) + "</strong>" +
        T(["The next card returns in about " + days + " day(s). Waiting until you have almost forgotten is what makes it stick.",
           "Thẻ tiếp theo quay lại sau khoảng " + days + " ngày. Chờ đến lúc gần quên rồi mới nhớ lại thì mới nhớ lâu."]) + "</p>" +
        '<div class="ag-row"><button type="button" class="lab-btn lab-btn-ghost" data-card-extra>' + T(["Practise anyway", "Vẫn muốn luyện tiếp"]) + "</button></div>" + foot;
      return;
    }
    el.innerHTML =
      '<p class="ag-question">' + T(c.q) + "</p>" +
      '<label class="ag-label" for="ag-text">' + T(["Answer from memory first (it is never sent anywhere)", "Tự trả lời theo trí nhớ trước (không gửi đi đâu cả)"]) + "</label>" +
      '<textarea id="ag-text" class="ag-text" rows="3" data-card-text></textarea>' +
      '<div aria-live="polite">' + (cards.shown ? '<p class="ag-answer">' + T(c.a) + "</p>" : "") + "</div>" +
      '<div class="ag-row">' + (cards.shown
        ? '<button type="button" class="lab-btn lab-btn-ghost" data-grade="0">' + T(["I missed it", "Tôi quên"]) + '</button><button type="button" class="lab-btn lab-btn-ghost" data-grade="1">' + T(["Partly", "Nhớ một phần"]) + '</button><button type="button" class="lab-btn" data-grade="2">' + T(["I knew it", "Tôi nhớ"]) + "</button>"
        : '<button type="button" class="lab-btn" data-card-show>' + T(["Show the answer", "Xem đáp án"]) + "</button>") + "</div>" + foot;
    $("[data-card-text]", el).value = typed;
  }

  function grade(g) {
    var r = rec(cards.cur.id);
    // Missed: back to box 0 and due again now. Partly: tomorrow. Knew it: one box up.
    // Extra practice never pushes a card further away than it already is.
    if (g === 0) r = { box: 0, due: 0 };
    else if (g === 1) r = { box: 1, due: Date.now() + DAY };
    else if (r.due <= Date.now()) { r.box = Math.min(5, r.box + 1); r.due = Date.now() + STEPS[r.box] * DAY; }
    state.cards[cards.cur.id] = r;
    save(); nextCard();
    var ta = $("[data-card-text]"); if (ta) ta.value = "";
  }

  /* ============================================================== EVENTS */
  var host = $("[data-aws-game]");
  if (!host) return;

  function focusOn(sel) { var n = $(sel, host); if (n) n.focus({ preventScroll: true }); }

  host.addEventListener("click", function (e) {
    var b = e.target.closest("button");
    if (!b || b.disabled) return;
    var d = b.dataset;
    if ("guess" in d) {
      gate.guess = d.guess;
      gate.streak = d.guess === solve(gate.sc).out ? gate.streak + 1 : 0;
      if (gate.streak > state.best) { state.best = gate.streak; save(); }
      renderGate(); focusOn("[data-gate-next]");
    } else if ("gateNext" in d) { gate.sc = makeGate(); gate.guess = null; renderGate(); focusOn("[data-guess]"); }
    else if ("phrase" in d) {
      if (+d.phrase === HUNTS[hunt.order[hunt.i]].key) hunt.found = +d.phrase; else { hunt.tries++; hunt.missed[d.phrase] = true; }
      renderHunt(); focusOn(hunt.found !== null ? "[data-answer]" : "[data-phrase]:not(:disabled)");
    } else if ("answer" in d) { hunt.ans = +d.answer; renderHunt(); focusOn("[data-hunt-next]"); }
    else if ("huntNext" in d) { nextHunt(); renderHunt(); focusOn("[data-phrase]"); }
    else if ("cardShow" in d) { cards.shown = true; renderCards(); focusOn("[data-grade='2']"); }
    else if ("grade" in d) { grade(+d.grade); renderCards(); focusOn("[data-card-text]"); }
    else if ("cardExtra" in d) { cards.extra = true; nextCard(); renderCards(); focusOn("[data-card-text]"); }
    else if ("cardReset" in d) {
      if (window.confirm(T(["Reset all card progress in this browser?", "Xóa toàn bộ tiến độ thẻ trong trình duyệt này?"]))) {
        state.cards = {}; cards.extra = false; save(); nextCard(); renderCards();
      }
    }
  });

  function renderAll() { renderGate(); renderHunt(); renderCards(); }
  nextHunt(); nextCard(); renderAll();
  new MutationObserver(renderAll).observe(root, { attributes: true, attributeFilter: ["data-lang"] });
})();
