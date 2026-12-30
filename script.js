const $ = id => document.getElementById(id);
const suggestionsBox = document.getElementById("studentSuggestions");
let activeIndex = -1;
let currentMatches = [];
let toastTimer = null;

/* ========= TOAST NOTIFICATION (Non-blocking UI message) ========= */

function showToast(message, isError = false) {
    let toast = document.getElementById("bccToast");
    if (!toast) {
        toast = document.createElement("div");
        toast.id = "bccToast";
        document.body.appendChild(toast);
    }

    toast.textContent = message;
    toast.className = isError ? "bcc-toast error-toast" : "bcc-toast";
    toast.style.display = "block";

    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => {
        toast.style.display = "none";
    }, 3000);
}

/* ========= FORMAT AMOUNT IN INR ========= */

function formatINR(val) {
    const num = Number(val);
    return isNaN(num) ? val : num.toLocaleString("en-IN");
}

/* ========= GENERATE RECEIPT ========= */

function generate() {
    let required = ['studentname', 'amount', 'paymentfor', 'standard'];
    let ok = true;

    required.forEach(id => {
        let el = $(id);
        if (!el.value.trim()) {
            el.classList.add('error');
            ok = false;
        } else {
            el.classList.remove('error');
        }
    });

    if (!ok) {
        showToast("Fill required fields", true);
        return;
    }

    let date = new Date().toLocaleDateString('en-GB');
    let studentName = $("studentname").value.trim();
    let standard = $("standard").value.trim();
    let paymentFor = $("paymentfor").value;
    let amount = formatINR($("amount").value.trim());
    let mode = $("mode").value;
    let receivedBy = $("receivedby").value;
    let note = $("note").value.trim() || "-";

    $("receipt").innerHTML = `
        <div class="receipt-top-accent"></div>
        <div class="receipt-inner">
            <div class="receipt-corner tl"></div>
            <div class="receipt-corner tr"></div>
            <div class="receipt-corner bl"></div>
            <div class="receipt-corner br"></div>

            <img src="logo.png" alt="Bombay Coaching Classes" class="receipt-logo">
            <div class="center small">G101, Ashiyana Complex, Adajan Patiya, Surat</div>
            <div class="center small contact-line">Contact: 9819484931</div>

            <div class="receipt-title-wrap">
                <span class="receipt-title-line-left"></span>
                <div class="receipt-title">FEES RECEIPT</div>
                <span class="receipt-title-line-right"></span>
            </div>

            <div class="receipt-meta">
                <div><b>Date:</b> <span class="receipt-meta-date">${date}</span></div>
                <span class="paid-badge">&#10003; PAID</span>
            </div>

            <div class="receipt-details-box">
                <div class="receipt-watermark">
                    <svg xmlns="http://www.w3.org/2000/svg" width="160" height="160" viewBox="0 0 120 80">
                        <polygon points="60,8 112,26 60,44 8,26" fill="#0D244F"/>
                        <path d="M26,34 L26,54 Q60,68 94,54 L94,34 L60,47 Z" fill="#0D244F"/>
                    </svg>
                </div>

                <div class="receipt-rows">
                    <div class="line"><b>Student Name</b> <span class="receipt-student-name">${studentName}</span></div>
                    <div class="line"><b>Standard</b> <span>Std ${standard}</span></div>
                    <div class="line"><b>Payment For</b> <span>${paymentFor}</span></div>
                    <div class="line"><b>Payment Mode</b> <span class="mode-badge">${mode}</span></div>
                    <div class="line"><b>Note</b> <span class="receipt-note-val">${note}</span></div>
                </div>
            </div>

            <div class="receipt-total-banner">
                <div>
                    <div class="receipt-total-label">Total Fees Paid</div>
                    <div class="receipt-total-sub">Received via ${mode}</div>
                </div>
                <div class="receipt-total-amount">₹${amount}/-</div>
            </div>

            <div class="receipt-sign-row">
                <div class="receipt-sign-box">
                    <div class="receipt-sign-name">${receivedBy}</div>
                    <div class="receipt-sign-line"></div>
                    <div class="receipt-sign-label">Received By</div>
                </div>
            </div>

            <div class="receipt-footer">
                <span class="footer-line"></span>
                <span class="footer-dot"></span>
                <span>Thank you!</span>
                <span class="footer-dot"></span>
                <span class="footer-line"></span>
            </div>
        </div>
    `;

    $("receipt").classList.remove("hidden");
    $("receipt").scrollIntoView({ behavior: "smooth" });
}

/* ========= DOWNLOAD JPG & UPLOAD TO WORKER ========= */

function generateAndUploadJPG() {
    const receipt = document.getElementById("receipt");

    if (!receipt || receipt.classList.contains("hidden")) {
        showToast("Pehle receipt generate karo", true);
        return;
    }

    try {
        html2canvas(receipt, { scale: 2, useCORS: true, backgroundColor: "#ffffff" }).then(canvas => {
            // ---------- 1) LOCAL DOWNLOAD ----------
            const fileName =
                document.getElementById("studentname").value + "_receipt.jpg";

            const downloadLink = document.createElement("a");
            downloadLink.href = canvas.toDataURL("image/jpeg", 0.92);
            downloadLink.download = fileName;
            downloadLink.click();

            // ---------- 2) UPLOAD TO WORKER ----------
            const imageBase64 = canvas.toDataURL("image/jpeg", 0.9);

            fetch("https://bombay-classes-api.ahmedgaziyani.workers.dev/save", {
                method: "POST",
                headers: {
                    "Content-Type": "application/json"
                },
                body: JSON.stringify({
                    student: document.getElementById("studentname").value,
                    amount: document.getElementById("amount").value,
                    mode: document.getElementById("mode").value,
                    paymentfor: document.getElementById("paymentfor").value,
                    image: imageBase64
                })
            })
                .then(res => res.json())
                .then(data => {
                    if (data.success) {
                        console.log("Upload success:", data.imageUrl);
                        showToast("Receipt downloaded & saved!");
                    } else {
                        showToast("Upload failed", true);
                    }
                })
                .catch(err => {
                    console.error(err);
                    showToast("Upload error", true);
                });
        });
    } catch (err) {
        console.error(err);
        showToast("Could not generate JPG", true);
    }
}

/* ========= HISTORY (READ ONLY) ========= */

let fullHistory = [];
let historyIndex = 0;
const PAGE_SIZE = 5;

async function openHistory() {
    const currentYear = new Date().getFullYear();
    const lastYear = currentYear - 1;
    const panel = document.getElementById("historyPanel");

    panel.innerHTML = "Loading...";
    panel.style.display = "block";

    try {
        const [currentRes, lastRes] = await Promise.all([
            fetch(`https://bombay-classes-api.ahmedgaziyani.workers.dev/history/${currentYear}`),
            fetch(`https://bombay-classes-api.ahmedgaziyani.workers.dev/history/${lastYear}`)
        ]);
        const currentData = await currentRes.json();
        const lastData = await lastRes.json();
        const combinedData = [...lastData, ...currentData];

        // Latest first
        fullHistory = combinedData.reverse();
        historyIndex = 0;

        renderHistory();
    } catch (err) {
        console.error(err);
        panel.innerHTML = "Failed to load history.";
    }
}

function renderHistory() {
    const panel = document.getElementById("historyPanel");

    let html = `
    <div class="table-responsive">
    <table>
      <tr>
        <th>#</th>
        <th>Student</th>
        <th>Amount</th>
        <th>Date</th>
        <th>View</th>
      </tr>
  `;

    const slice = fullHistory.slice(0, historyIndex + PAGE_SIZE);
    historyIndex = slice.length;

    slice.forEach((x, i) => {
        html += `
      <tr>
        <td>${i + 1}</td>
        <td>${x.student}</td>
        <td>₹${x.amount}</td>
        <td>${x.date}</td>
        <td class="icon-col">
          <a href="https://bombay-classes-api.ahmedgaziyani.workers.dev/image/${x.id}" target="_blank">
            <svg class="folder-icon" xmlns="http://www.w3.org/2000/svg"
                width="20" height="20" viewBox="0 0 24 24" fill="none"
                stroke="currentColor" stroke-width="1.8"
                stroke-linecap="round" stroke-linejoin="round">
                <path d="M3 7h5l2 3h11v9a2 2 0 0 1-2 2H3a2 2 0 0 1-2-2V9a2 2 0 0 1 2-2z"/>
            </svg>
          </a>
        </td>
      </tr>
    `;
    });

    html += "</table></div>";

    if (historyIndex < fullHistory.length) {
        html += `
      <button onclick="renderHistory()" class="btn-primary" style="margin-top:12px;width:100%;">
        Show More
      </button>
    `;
    }

    panel.innerHTML = html;
}

/* ========= AUTOCOMPLETE STUDENT NAME ========= */

document.addEventListener("DOMContentLoaded", () => {
    const STUDENT_API = "https://studentdb.ahmedgaziyani.workers.dev/";
    let students = [];
    let selectedStudentId = null;
    let activeIndex = -1;
    let currentMatches = [];

    const studentNameInput = document.getElementById("studentname");
    const stdInput = document.getElementById("standard");
    const suggestionsBox = document.getElementById("studentSuggestions");

    function selectStudent(student) {
        studentNameInput.value = student.name;
        stdInput.value = student.std;
        selectedStudentId = student.id;

        suggestionsBox.innerHTML = "";
        suggestionsBox.style.display = "none";
    }

    // Load students from Worker API
    fetch(STUDENT_API)
        .then(res => res.json())
        .then(data => {
            students = data;
            console.log("Students ready:", students);
        })
        .catch(err => console.error("Failed to load students:", err));

    // Input autocomplete
    studentNameInput.addEventListener("input", () => {
        const value = studentNameInput.value.toLowerCase();
        suggestionsBox.innerHTML = "";
        activeIndex = -1;

        if (!value) {
            suggestionsBox.style.display = "none";
            return;
        }

        currentMatches = students.filter(s =>
            s.name.toLowerCase().includes(value)
        );

        if (!currentMatches.length) {
            suggestionsBox.style.display = "none";
            return;
        }

        suggestionsBox.style.display = "block";

        currentMatches.forEach(student => {
            const div = document.createElement("div");
            div.textContent = `${student.name} — ${student.std}`;
            div.onmousedown = () => selectStudent(student);
            suggestionsBox.appendChild(div);
        });
    });

    // Keyboard navigation
    studentNameInput.addEventListener("keydown", (e) => {
        const items = suggestionsBox.children;
        if (!items.length) return;

        if (e.key === "ArrowDown") {
            e.preventDefault();
            activeIndex = (activeIndex + 1) % items.length;
            highlight(items);
        }

        if (e.key === "ArrowUp") {
            e.preventDefault();
            activeIndex = (activeIndex - 1 + items.length) % items.length;
            highlight(items);
        }

        if (e.key === "Enter" && activeIndex > -1) {
            e.preventDefault();
            selectStudent(currentMatches[activeIndex]);
        }
    });

    function highlight(items) {
        Array.from(items).forEach((el, i) => {
            el.style.background = i === activeIndex ? "#e5e7eb" : "#fff";
        });
    }
});

/* ========= RECEIVED BY DEFAULT STYLING ========= */

document.addEventListener("DOMContentLoaded", () => {
    const receivedByInput = document.getElementById("receivedby");

    if (receivedByInput) {
        receivedByInput.value = "Imran Sir";
        receivedByInput.style.color = "#9ca3af";

        receivedByInput.addEventListener("input", () => {
            receivedByInput.style.color = "#111827";
        });
    }
});
