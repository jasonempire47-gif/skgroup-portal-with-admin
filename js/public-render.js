import {
  db,
  collection,
  query,
  orderBy,
  onSnapshot
} from "../firebase/firebase-config.js";

export function renderSection(sectionName, containerId) {
  const container = document.getElementById(containerId);

  if (!container) {
    console.error("Container not found:", containerId);
    return;
  }

  const q = query(
    collection(db, sectionName),
    orderBy("createdAt", "desc")
  );

  onSnapshot(q, (snapshot) => {
    container.innerHTML = "";

    if (snapshot.empty) {
      container.innerHTML = `
        <div class="cms-empty">
          No uploaded content yet.
        </div>
      `;
      return;
    }

    snapshot.forEach((docSnap) => {
      const data = docSnap.data();

      const card = document.createElement("article");
      card.className = "cms-live-card";

      card.innerHTML = `
        <div class="cms-live-image">
          ${
            data.imageURL
              ? `<img src="${data.imageURL}" alt="${data.title || "Content"}">`
              : `<span>No Image</span>`
          }
        </div>

        <div class="cms-live-body">

          <span class="cms-live-category">
            ${data.category || "General"}
          </span>

          <h3>${data.title || "Untitled"}</h3>

          <p>${data.description || ""}</p>

          <div class="cms-live-actions">
            ${
              data.buttonLink
                ? `<a href="${data.buttonLink}" target="_blank">${data.buttonText || "Open"}</a>`
                : ""
            }

            ${
              data.fileURL
                ? `<a href="${data.fileURL}" target="_blank">Download File</a>`
                : ""
            }
          </div>

        </div>
      `;

      container.appendChild(card);
    });
  }, (error) => {
    console.error("Firestore error:", error);

    container.innerHTML = `
      <div class="cms-error">
        Firebase loading error: ${error.message}
      </div>
    `;
  });
}