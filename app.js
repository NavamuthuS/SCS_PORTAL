// --- DATABASE HANDLER ---
const DB = {
    get: (key) => JSON.parse(localStorage.getItem(`scs_p_${key}`)) || [],
    set: (key, val) => localStorage.setItem(`scs_p_${key}`, JSON.stringify(val)),
};

// --- CONFIGURATIONS ---
const SCRIPT_URL = "https://script.google.com/macros/s/AKfycbxyijM7QeU1-_-PFhTbHxAUBTfWo6Az2sJsBDF-Ctbyw2g3cPr1ZADgAMsyGU_nDerZ/exec";
const EMAIL_SERVICE_ID = "service_7fc6kri"; 
const TEMPLATE_CONFIRM_ID = "template_uczqcfn"; 
const PUBLIC_KEY = "Kc36P3KfzgJ7SCfRi"; 

let currentUser = JSON.parse(localStorage.getItem('scs_p_user')) || null;
let currentRoleContext = '';
let currentAdminTab = 'students'; 

// --- INITIALIZATION ---
(function() { 
    emailjs.init(PUBLIC_KEY);
})();

const hash = (pass) => btoa(pass); 

function init() {
    const existingUsers = DB.get('users');
    if (existingUsers.length === 0) {
        const defaultUsers = [{ 
            email: 'admin@college.edu', 
            password: hash('admin'), 
            role: 'admin', 
            name: 'Placement Head' 
        }];
        DB.set('users', defaultUsers);
    }
    if (!localStorage.getItem('scs_p_jobs')) DB.set('jobs', []);
    currentUser ? showDashboard() : showPage('page-role-selection');
}

// --- NAVIGATION & RESET LOGIC ---
function showPage(id) {
    document.querySelectorAll('.view').forEach(v => {
        v.classList.add('hidden');
        v.style.display = 'none'; 
    });
    
    const target = document.getElementById(id);
    if (target) {
        target.classList.remove('hidden');
        target.style.display = 'block'; 
    }

    // Reset Search Inputs whenever switching pages
    const adminSearch = document.getElementById('admin-search');
    const studentSearch = document.getElementById('student-search');
    if (adminSearch) adminSearch.value = '';
    if (studentSearch) studentSearch.value = '';

    closeModal();
}

function handleBack() { showPage('page-role-selection'); }

// --- AUTH LOGIC ---
function showAuthPage(role) {
    currentRoleContext = role;
    if (role === 'admin') showForm('login');
    else {
        showPage('page-student-choice'); 
        document.getElementById('choice-login-btn').onclick = () => showForm('login');
        document.getElementById('choice-reg-btn').onclick = () => showForm('reg');
    }
}

function showForm(type) {
    showPage('page-auth');
    const loginForm = document.getElementById('login-form');
    const regForm = document.getElementById('reg-form');
    if (type === 'login') {
        loginForm.classList.remove('hidden');
        regForm.classList.add('hidden');
    } else {
        regForm.classList.remove('hidden');
        loginForm.classList.add('hidden');
        const stFields = document.getElementById('student-only-fields');
        if(stFields) stFields.style.display = currentRoleContext === 'employer' ? 'none' : 'block';
    }
}

function handleLogin() {
    const email = document.getElementById('login-email').value;
    const pass = hash(document.getElementById('login-password').value);
    const users = DB.get('users');
    const user = users.find(u => u.email === email && u.password === pass && u.role === currentRoleContext);
    
    if (user) {
        currentUser = user;
        localStorage.setItem('scs_p_user', JSON.stringify(user));

        const adminSearch = document.getElementById('admin-search');
        const studentSearch = document.getElementById('student-search');
        
        if (adminSearch) adminSearch.value = ""; 
        if (studentSearch) studentSearch.value = "";

        showDashboard();
    } else {
        alert("Invalid Credentials!");
    }
}

async function handleRegister() {
    const name = document.getElementById('reg-name').value;
    const email = document.getElementById('reg-email').value;
    const pass = document.getElementById('reg-password').value;
    if(!name || !email || !pass) return alert("Fill mandatory fields!");
    const users = DB.get('users');
    if (users.find(u => u.email === email)) return alert("User already exists!");

    const newUser = {
        name, email, password: hash(pass), role: currentRoleContext,
        applications: [], portfolio: []
    };
    if (currentRoleContext === 'student') {
        newUser.dept = document.getElementById('reg-dept').value;
        newUser.cgpa = parseFloat(document.getElementById('reg-cgpa').value) || 0;
        newUser.skills = document.getElementById('reg-skills').value;
    }
    users.push(newUser);
    DB.set('users', users);
    showToast("Success", "Registered! Please Login.");
    await syncToSheet({ type: "USER_REG", ...newUser });
    showForm('login');
}

function showDashboard() {
    if (currentUser.role === 'admin') renderAdmin();
    else if (currentUser.role === 'employer') renderEmployer();
    else renderStudent();
}

// --- ADMIN PORTAL ---
function switchAdminTab(tab) {
    currentAdminTab = tab;
    renderAdmin();
}

function renderAdmin() {
    showPage('page-admin-dashboard');
    const users = DB.get('users');
    const jobs = DB.get('jobs');
    const students = users.filter(u => u.role === 'student');
    const searchVal = (document.getElementById('admin-search')?.value || "").toLowerCase();

    document.getElementById('stat-total-students').innerText = students.length;
    document.getElementById('stat-total-employers').innerText = users.filter(u => u.role === 'employer').length;
    document.getElementById('stat-total-jobs').innerText = jobs.length;

    const listDiv = document.getElementById('admin-list-view');

    if (currentAdminTab === 'students') {
        const filteredStudents = students.filter(s => s.name.toLowerCase().includes(searchVal));
        listDiv.innerHTML = `
            <div class="glass-card">
                <h3>Student Database</h3>
                <div style="overflow-x: auto;">
                    <table style="width:100%; border-collapse: collapse;">
                        <thead>
                            <tr style="text-align:left; border-bottom: 2px solid #444;">
                                <th style="padding:10px;">Student Details</th>
                                <th>Status</th>
                                <th>Action</th>
                            </tr>
                        </thead>
                        <tbody>
                            ${filteredStudents.map(s => {
                                const appCount = s.applications ? s.applications.length : 0;
                                return `
                                <tr style="border-bottom:1px solid #333;">
                                    <td style="padding:10px;">
                                        <b>${s.name}</b><br>
                                        <small style="color:#aaa;">${s.dept || 'N/A'} | CGPA: ${s.cgpa}</small>
                                    </td>
                                    <td>
                                        ${appCount > 0 
                                            ? `<button class="btn" style="background:#10b981; font-size:10px; padding:5px 8px;" onclick="viewAppliedJobs('${s.email}')">Applied (${appCount})</button>` 
                                            : '<span style="color:#ef4444; font-size:12px; font-weight:bold;">No Apps</span>'}
                                    </td>
                                    <td>
                                        <button class="btn btn-error" style="padding:5px 8px;" onclick="deleteUser('${s.email}', 'student')">Remove</button>
                                    </td>
                                </tr>`;
                            }).join('')}
                        </tbody>
                    </table>
                </div>
            </div>`;
    } else {
        const filteredJobs = jobs.filter(j => j.role.toLowerCase().includes(searchVal) || j.company.toLowerCase().includes(searchVal));
        listDiv.innerHTML = `
            <div class="glass-card">
                <div style="display:flex; justify-content: space-between; align-items:center; margin-bottom:10px;">
                    <h3 style="margin:0;">Global Job Listings</h3>
                    <button class="btn btn-primary" onclick="openModal()">+ Add New Job</button>
                </div>
                <table style="width:100%; border-collapse: collapse;">
                    ${filteredJobs.map(j => `
                        <tr style="border-bottom:1px solid #333;">
                            <td style="padding:10px;"><b>${j.role}</b><br><small>${j.company}</small></td>
                            <td>Min CGPA: ${j.minCgpa}</td>
                            <td><button class="btn btn-error" onclick="deleteJob(${j.id})">Delete</button></td>
                        </tr>
                    `).join('')}
                </table>
            </div>`;
    }
}

function viewAppliedJobs(email) {
    const users = DB.get('users');
    const jobs = DB.get('jobs');
    const student = users.find(u => u.email === email);
    if (!student.applications || student.applications.length === 0) return alert("No applications found.");
    const appliedNames = student.applications.map(id => jobs.find(j => j.id === id)?.role || "Deleted Job").join('\n- ');
    alert(`Student: ${student.name}\n\nApplied Jobs:\n- ${appliedNames}`);
}

async function addNewJob() {
    const role = document.getElementById('job-role').value;
    const company = document.getElementById('job-comp-name').value;
    const minCgpa = document.getElementById('job-cgpa').value;
    if(!role || !company || !minCgpa) return alert("Please fill all details!");
    const jobs = DB.get('jobs');
    jobs.push({
        id: Date.now(),
        role, company, minCgpa: parseFloat(minCgpa),
        postedBy: currentUser.email
    });
    DB.set('jobs', jobs);
    closeModal();
    document.getElementById('job-role').value = '';
    document.getElementById('job-comp-name').value = '';
    document.getElementById('job-cgpa').value = '';
    showToast("Success", "Job Posted!");
    currentUser.role === 'admin' ? renderAdmin() : renderEmployer();
}

function deleteJob(id) {
    if (confirm("Delete this job posting?")) {
        let jobs = DB.get('jobs').filter(j => j.id !== id);
        DB.set('jobs', jobs);
        showToast("Deleted", "Job removed.");
        currentUser.role === 'admin' ? renderAdmin() : renderEmployer();
    }
}

function deleteUser(email, type) {
    if (confirm(`Remove this ${type}?`)) {
        DB.set('users', DB.get('users').filter(u => u.email !== email));
        renderAdmin();
        showToast("Deleted", "User removed.");
    }
}

function renderEmployer() {
    showPage('page-employer-dashboard');
    document.getElementById('emp-welcome').innerText = `Welcome, ${currentUser.name}`;
    const myJobs = DB.get('jobs').filter(j => j.postedBy === currentUser.email);
    document.getElementById('employer-job-list').innerHTML = myJobs.map(j => `
        <div class="glass-card" style="margin-bottom:10px; display:flex; justify-content:space-between; align-items:center;">
            <div><b>${j.role}</b><br><small>${j.company}</small></div>
            <button class="btn btn-error" onclick="deleteJob(${j.id})">Delete</button>
        </div>`).join('');
}

function renderStudent() {
    showPage('page-student-dashboard');
    document.getElementById('st-welcome').innerText = `Welcome, ${currentUser.name}`;
    const allJobs = DB.get('jobs');
    const searchVal = (document.getElementById('student-search')?.value || "").toLowerCase();
    const filteredJobs = allJobs.filter(j => j.role.toLowerCase().includes(searchVal) || j.company.toLowerCase().includes(searchVal));
    document.getElementById('student-job-list').innerHTML = filteredJobs.map(job => {
        const hasApplied = currentUser.applications?.includes(job.id);
        const isEligible = (currentUser.cgpa || 0) >= (job.minCgpa || 0);
        return `
            <div class="glass-card" style="margin-bottom:15px; border-left: 5px solid ${isEligible ? '#10b981' : '#ef4444'}">
                <div style="display:flex; justify-content: space-between; align-items: center;">
                    <div><h4>${job.role}</h4><p>${job.company} (Min CGPA: ${job.minCgpa})</p></div>
                    ${hasApplied ? '<button class="btn" style="background:#4b5563;" disabled>Applied ✓</button>' : 
                    `<button class="btn btn-primary" onclick="applyForJob(${job.id})">Apply Now</button>`}
                </div>
            </div>`;
    }).join('');
}

async function applyForJob(jobId) {
    const job = DB.get('jobs').find(j => j.id === jobId);
    if (currentUser.cgpa < job.minCgpa) return alert("Ineligible CGPA!");
    try {
        await emailjs.send(EMAIL_SERVICE_ID, TEMPLATE_CONFIRM_ID, {
            to_name: currentUser.name, to_email: currentUser.email,
            job_role: job.role, company_name: job.company
        });
        if (!currentUser.applications) currentUser.applications = [];
        currentUser.applications.push(jobId);
        let users = DB.get('users');
        users[users.findIndex(u => u.email === currentUser.email)] = currentUser;
        DB.set('users', users);
        localStorage.setItem('scs_p_user', JSON.stringify(currentUser));
        showToast("Applied", "Success!");
        renderStudent();
    } catch (err) { alert("Failed: " + err.text); }
}

function searchAdminData() { renderAdmin(); }
function logout() { 
    localStorage.removeItem('scs_p_user'); 
    if(document.getElementById('admin-search')) document.getElementById('admin-search').value = '';
    location.reload(); 
}
async function syncToSheet(payload) { try { await fetch(SCRIPT_URL, { method: 'POST', mode: 'no-cors', body: JSON.stringify(payload) }); } catch (e) { } }

function openModal() { 
    const modal = document.getElementById('modal-container');
    if(modal) { modal.style.display = 'flex'; modal.classList.remove('hidden'); }
}

function closeModal() { 
    const modal = document.getElementById('modal-container');
    if(modal) { modal.style.display = 'none'; modal.classList.add('hidden'); }
}

function showToast(title, msg) {
    const t = document.getElementById('toast');
    if(t) { t.innerHTML = `<b>${title}</b><br>${msg}`; t.classList.remove('hidden'); setTimeout(() => t.classList.add('hidden'), 3000); }
}

init();

// --- PARTICLE BACKGROUND INITIALIZATION ---
async function loadParticles() {
    await tsParticles.load("tsparticles", {
        particles: {
            number: { value: 80, density: { enable: true, value_area: 800 } },
            color: { value: "#00f2fe" },
            shape: { type: "circle" },
            opacity: { value: 0.5, random: true },
            size: { value: 3, random: true },
            line_linked: {
                enable: true,
                distance: 150,
                color: "#4facfe",
                opacity: 0.4,
                width: 1
            },
            move: {
                enable: true,
                speed: 2,
                direction: "none",
                random: false,
                straight: false,
                out_mode: "out",
                bounce: false,
            }
        },
        interactivity: {
            detect_on: "canvas",
            events: {
                onhover: { enable: true, mode: "grab" },
                onclick: { enable: true, mode: "push" },
                resize: true
            },
            modes: {
                grab: { distance: 140, line_linked: { opacity: 1 } },
                push: { particles_nb: 4 }
            }
        },
        retina_detect: true
    });
}

loadParticles();