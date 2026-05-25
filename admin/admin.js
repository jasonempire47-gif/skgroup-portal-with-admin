import {
  auth,
  db,
  storage,
  signOut,
  onAuthStateChanged,
  collection,
  addDoc,
  doc,
  updateDoc,
  deleteDoc,
  onSnapshot,
  serverTimestamp,
  ref,
  uploadBytes,
  getDownloadURL
} from '../firebase/firebase-config.js';

// OPTIONAL SECURITY LAYER:
// Add allowed admin emails here. Leave empty [] if every Firebase Auth user can access.
const ADMIN_EMAILS = [];
// Example: const ADMIN_EMAILS = ['admin@spinking.com'];

const sectionNames = {
  dashboard: 'Dashboard',
  handbook: 'Handbook',
  hrcenter: 'HR Center',
  sopcenter: 'SOP Center',
  compliance: 'Compliance',
  policies: 'Policies',
  formsandtemplates: 'Forms & Templates',
  training: 'Training',
  announcements: 'Announcements',
  support: 'Support'
};

let currentSection = 'dashboard';
let editingId = null;
let allItems = [];
let unsubscribeContent = null;
let existingImageURL = '';
let existingFileURL = '';

const authLoader = document.getElementById('authLoader');
const adminApp = document.getElementById('adminApp');
const sectionNav = document.getElementById('sectionNav');
const sectionTitle = document.getElementById('sectionTitle');
const sectionSubtitle = document.getElementById('sectionSubtitle');
const currentCollection = document.getElementById('currentCollection');
const contentBody = document.getElementById('contentBody');
const addBtn = document.getElementById('addBtn');
const logoutBtn = document.getElementById('logoutBtn');
const searchInput = document.getElementById('searchInput');
const modal = document.getElementById('contentModal');
const closeModalBtn = document.getElementById('closeModalBtn');
const cancelBtn = document.getElementById('cancelBtn');
const contentForm = document.getElementById('contentForm');
const saveBtn = document.getElementById('saveBtn');
const modalTitle = document.getElementById('modalTitle');
const modalHint = document.getElementById('modalHint');
const toast = document.getElementById('toast');

const fields = {
  title: document.getElementById('title'),
  description: document.getElementById('description'),
  category: document.getElementById('category'),
  buttonText: document.getElementById('buttonText'),
  buttonLink: document.getElementById('buttonLink'),
  imageFile: document.getElementById('imageFile'),
  fileUpload: document.getElementById('fileUpload'),
  currentImageText: document.getElementById('currentImageText'),
  currentFileText: document.getElementById('currentFileText')
};

onAuthStateChanged(auth, async (user) => {
  if (!user) {
    window.location.href = 'login.html';
    return;
  }

  if (ADMIN_EMAILS.length > 0 && !ADMIN_EMAILS.includes(user.email)) {
    await signOut(auth);
    alert('Unauthorized admin account. Please login with an allowed admin email.');
    window.location.href = 'login.html';
    return;
  }

  authLoader.style.display = 'none';
  adminApp.style.display = 'grid';
  loadSection(currentSection);
});

sectionNav.addEventListener('click', (e) => {
  const link = e.target.closest('a[data-section]');
  if (!link) return;
  e.preventDefault();

  currentSection = link.dataset.section;

  document.querySelectorAll('#sectionNav a').forEach(a => a.classList.remove('active'));
  link.classList.add('active');

  searchInput.value = '';
  loadSection(currentSection);
});

logoutBtn.addEventListener('click', async () => {
  await signOut(auth);
  window.location.href = 'login.html';
});

addBtn.addEventListener('click', () => openModal());
closeModalBtn.addEventListener('click', closeModal);
cancelBtn.addEventListener('click', closeModal);

modal.addEventListener('click', (e) => {
  if (e.target === modal) closeModal();
});

searchInput.addEventListener('input', () => renderTable());

contentForm.addEventListener('submit', async (e) => {
  e.preventDefault();

  const title = fields.title.value.trim();
  const description = fields.description.value.trim();

  if (!title || !description) {
    showToast('Title and description are required.', 'error');
    return;
  }

  saveBtn.disabled = true;
  saveBtn.innerHTML = '<i class="fa-solid fa-spinner fa-spin"></i> Saving...';

  try {
    let imageURL = existingImageURL;
    let fileURL = existingFileURL;

    const image = fields.imageFile.files[0];
    const file = fields.fileUpload.files[0];

    if (image) {
      imageURL = await uploadFileToStorage(image, `${currentSection}/images`);
    }

    if (file) {
      fileURL = await uploadFileToStorage(file, `${currentSection}/files`);
    }

    const payload = {
      title,
      description,
      category: fields.category.value.trim(),
      buttonText: fields.buttonText.value.trim(),
      buttonLink: fields.buttonLink.value.trim(),
      imageURL,
      fileURL,
      section: currentSection,
      updatedAt: serverTimestamp()
    };

    if (editingId) {
      await updateDoc(doc(db, currentSection, editingId), payload);
      showToast('Content updated successfully.', 'success');
    } else {
      payload.createdAt = serverTimestamp();
      await addDoc(collection(db, currentSection), payload);
      showToast('Content added successfully.', 'success');
    }

    closeModal();
  } catch (error) {
    console.error(error);
    showToast(`Save failed: ${cleanError(error.message)}`, 'error');
  } finally {
    saveBtn.disabled = false;
    saveBtn.innerHTML = '<i class="fa-solid fa-floppy-disk"></i> Save Content';
  }
});

function loadSection(section) {
  sectionTitle.textContent = sectionNames[section] || section;
  sectionSubtitle.textContent = `Manage ${sectionNames[section] || section} public page content.`;
  currentCollection.textContent = section;

  if (unsubscribeContent) unsubscribeContent();

  contentBody.innerHTML = '<tr><td colspan="7" class="emptyCell">Loading content...</td></tr>';

  unsubscribeContent = onSnapshot(collection(db, section), (snapshot) => {
    allItems = [];
    snapshot.forEach((documentSnapshot) => {
      allItems.push({ id: documentSnapshot.id, ...documentSnapshot.data() });
    });

    allItems.sort((a, b) => {
      const aTime = a.createdAt?.seconds || 0;
      const bTime = b.createdAt?.seconds || 0;
      return bTime - aTime;
    });

    renderStats();
    renderTable();
  }, (error) => {
    console.error(error);
    contentBody.innerHTML = `<tr><td colspan="7" class="emptyCell">Firestore error: ${cleanError(error.message)}</td></tr>`;
    showToast('Realtime connection failed. Check Firestore rules/config.', 'error');
  });
}

function renderStats() {
  document.getElementById('totalCount').textContent = allItems.length;
  document.getElementById('imageCount').textContent = allItems.filter(i => i.imageURL).length;
  document.getElementById('fileCount').textContent = allItems.filter(i => i.fileURL).length;
}

function renderTable() {
  const search = searchInput.value.trim().toLowerCase();

  const filtered = allItems.filter(item => {
    const combined = `${item.title || ''} ${item.description || ''} ${item.category || ''}`.toLowerCase();
    return combined.includes(search);
  });

  if (filtered.length === 0) {
    contentBody.innerHTML = '<tr><td colspan="7" class="emptyCell">No content found for this section.</td></tr>';
    return;
  }

  contentBody.innerHTML = filtered.map(item => `
    <tr>
      <td>
        ${item.imageURL
          ? `<img src="${escapeAttr(item.imageURL)}" class="previewImg" alt="Preview">`
          : `<div class="noPreview"><i class="fa-solid fa-image"></i></div>`
        }
      </td>
      <td><strong>${escapeHTML(item.title || 'Untitled')}</strong></td>
      <td><span class="categoryBadge">${escapeHTML(item.category || 'General')}</span></td>
      <td class="descCell">${escapeHTML(shorten(item.description || '', 130))}</td>
      <td>
        <div class="linkGroup">
          ${item.buttonLink ? `<a class="miniLink" href="${escapeAttr(item.buttonLink)}" target="_blank">Button</a>` : ''}
          ${item.fileURL ? `<a class="miniLink" href="${escapeAttr(item.fileURL)}" target="_blank">File</a>` : ''}
          ${!item.buttonLink && !item.fileURL ? '<span style="color:#888">No links</span>' : ''}
        </div>
      </td>
      <td>${formatDate(item.updatedAt || item.createdAt)}</td>
      <td>
        <div class="actionGroup">
          <button class="actionBtn editBtn" data-action="edit" data-id="${item.id}"><i class="fa-solid fa-pen"></i></button>
          <button class="actionBtn deleteBtn" data-action="delete" data-id="${item.id}"><i class="fa-solid fa-trash"></i></button>
        </div>
      </td>
    </tr>
  `).join('');

  contentBody.querySelectorAll('[data-action="edit"]').forEach(btn => {
    btn.addEventListener('click', () => {
      const item = allItems.find(x => x.id === btn.dataset.id);
      if (item) openModal(item);
    });
  });

  contentBody.querySelectorAll('[data-action="delete"]').forEach(btn => {
    btn.addEventListener('click', () => deleteItem(btn.dataset.id));
  });
}

function openModal(item = null) {
  editingId = item?.id || null;
  existingImageURL = item?.imageURL || '';
  existingFileURL = item?.fileURL || '';

  modalTitle.textContent = editingId ? 'Edit Content' : 'Add Content';
  modalHint.textContent = editingId ? 'Update this record. Existing files stay unless you upload new ones.' : 'Create a new public page record.';

  fields.title.value = item?.title || '';
  fields.description.value = item?.description || '';
  fields.category.value = item?.category || '';
  fields.buttonText.value = item?.buttonText || '';
  fields.buttonLink.value = item?.buttonLink || '';
  fields.imageFile.value = '';
  fields.fileUpload.value = '';
  fields.currentImageText.textContent = existingImageURL ? 'Current image saved. Upload a new image only if you want to replace it.' : '';
  fields.currentFileText.textContent = existingFileURL ? 'Current file saved. Upload a new file only if you want to replace it.' : '';

  modal.classList.add('show');
  modal.setAttribute('aria-hidden', 'false');
}

function closeModal() {
  modal.classList.remove('show');
  modal.setAttribute('aria-hidden', 'true');
  contentForm.reset();
  editingId = null;
  existingImageURL = '';
  existingFileURL = '';
}

async function uploadFileToStorage(file, folder) {
  const safeName = file.name.replace(/[^a-zA-Z0-9._-]/g, '_');
  const path = `uploads/${folder}/${Date.now()}_${safeName}`;
  const fileRef = ref(storage, path);
  await uploadBytes(fileRef, file);
  return await getDownloadURL(fileRef);
}

async function deleteItem(id) {
  const item = allItems.find(x => x.id === id);
  const ok = confirm(`Delete "${item?.title || 'this content'}" permanently?`);
  if (!ok) return;

  try {
    await deleteDoc(doc(db, currentSection, id));
    showToast('Content deleted successfully.', 'success');
  } catch (error) {
    console.error(error);
    showToast(`Delete failed: ${cleanError(error.message)}`, 'error');
  }
}

function showToast(message, type = 'success') {
  toast.textContent = message;
  toast.className = `toast show ${type}`;
  setTimeout(() => toast.className = 'toast', 3600);
}

function shorten(text, max) {
  if (!text) return '';
  return text.length > max ? `${text.slice(0, max)}...` : text;
}

function formatDate(value) {
  if (!value) return '-';
  try {
    const date = value.toDate ? value.toDate() : new Date(value);
    return date.toLocaleString();
  } catch {
    return '-';
  }
}

function escapeHTML(value) {
  return String(value)
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&#039;');
}

function escapeAttr(value) {
  return escapeHTML(value);
}

function cleanError(message) {
  return String(message).replace('Firebase: ', '').replaceAll('(', '').replaceAll(')', '');
}
