import { getSupabaseClient, isSupabaseConfigured } from "./supabase-client.js";

const carousel = document.querySelector(".carousel");
const image = document.querySelector(".carousel-image");
const title = document.querySelector(".carousel-title");
const description = document.querySelector(".carousel-description");
const carouselDate = document.querySelector(".carousel-date");
const count = document.querySelector(".carousel-count");
const dotsContainer = document.querySelector(".carousel-dots");
const storiesGrid = document.querySelector(".stories-grid");
const storyViewer = document.querySelector(".story-viewer");
const storyImage = document.querySelector(".story-viewer-image");
const storyTitle = document.querySelector(".story-viewer-title");
const storyDescription = document.querySelector(".story-viewer-description");
const storyDate = document.querySelector(".story-viewer-date");
const storyProgress = document.querySelector(".story-progress");
const adminPanel = document.querySelector("#gallery-admin");
const adminStatus = document.querySelector("#gallery-admin-status");
const photoForm = document.querySelector("#gallery-photo-form");
const photoIdInput = document.querySelector("#gallery-photo-id");
const photoFileInput = document.querySelector("#gallery-photo-file");
const photoTitleInput = document.querySelector("#gallery-photo-title");
const photoAltInput = document.querySelector("#gallery-photo-alt");
const photoDescriptionInput = document.querySelector("#gallery-photo-description");
const photoDateInput = document.querySelector("#gallery-photo-date");
const photoFormTitle = document.querySelector("#gallery-photo-form-title");
const photoSaveButton = document.querySelector("#gallery-photo-save");
const photoCancelButton = document.querySelector("#gallery-photo-cancel");
const photoList = document.querySelector("#gallery-photo-list");
const storyForm = document.querySelector("#gallery-story-form");
const storySelect = document.querySelector("#gallery-story-select");
const storyNameInput = document.querySelector("#gallery-story-name");
const storyCategoryInput = document.querySelector("#gallery-story-category");
const storyPhotosSelect = document.querySelector("#gallery-story-photos");
const storyDeleteButton = document.querySelector("#gallery-story-delete");
const storyFormTitle = document.querySelector("#gallery-story-form-title");
const storySaveButton = document.querySelector("#gallery-story-save");

let supabase;
let currentUser;
let photos = [];
let stories = [];
let activePhotoIndex = 0;
let activeStoryIndex = 0;
let activeSlideIndex = 0;
let storyTimer;
let carouselTransitionTimeout;
let carouselTransitionId = 0;
const storyDuration = 5000;
const reduceMotion = window.matchMedia("(prefers-reduced-motion: reduce)");
let parallaxFrame = 0;
const samplePhotos = [
  {
    image_path: "https://images.unsplash.com/photo-1470770841072-f978cf4d019e?auto=format&fit=crop&w=1400&q=85",
    alt: "Lago rodeado de montañas y árboles",
    title: "Entre montañas",
    description: "Un lugar tranquilo para respirar y disfrutar.",
    display_date: "Fecha de ejemplo · 2024",
  },
  {
    image_path: "https://images.unsplash.com/photo-1490750967868-88aa4486c946?auto=format&fit=crop&w=1400&q=85",
    alt: "Flores de colores iluminadas por el sol",
    title: "Flores y primavera",
    description: "Los pequeños detalles también hacen bonito el día.",
    display_date: "Fecha de ejemplo · 2024",
  },
  {
    image_path: "https://images.unsplash.com/photo-1518837695005-2083093ee35b?auto=format&fit=crop&w=1400&q=85",
    alt: "Olas tranquilas junto a la costa",
    title: "Un rato frente al mar",
    description: "Escuchar las olas y dejar pasar el tiempo.",
    display_date: "Fecha de ejemplo · 2024",
  },
  {
    image_path: "https://images.unsplash.com/photo-1500530855697-b586d89ba3ee?auto=format&fit=crop&w=1000&q=85",
    alt: "Sendero verde en medio de la naturaleza",
    title: "Un paseo sin prisa",
    description: "Un paseo sin prisa y un paisaje para recordar.",
    display_date: "Fecha de ejemplo · 2024",
  },
  {
    image_path: "https://images.unsplash.com/photo-1494972308805-463bc619d34e?auto=format&fit=crop&w=1000&q=85",
    alt: "Flores silvestres en un jardín",
    title: "Flores silvestres",
    description: "Me gusta encontrar belleza en las cosas sencillas.",
    display_date: "Fecha de ejemplo · 2024",
  },
  {
    image_path: "https://images.unsplash.com/photo-1507525428034-b723cf961d3e?auto=format&fit=crop&w=1000&q=85",
    alt: "Playa junto al mar en un día soleado",
    title: "Un día de playa",
    description: "De esos lugares a los que siempre dan ganas de volver.",
    display_date: "Fecha de ejemplo · 2024",
  },
];
photos = samplePhotos.slice(0, 3);
stories = [
  { title: "Un día en la naturaleza", category: "Naturaleza", slides: [samplePhotos[0], samplePhotos[3]] },
  { title: "Flores y detalles", category: "Detalles", slides: [samplePhotos[1], samplePhotos[4]] },
  { title: "Escapada al mar", category: "Escapadas", slides: [samplePhotos[2], samplePhotos[5]] },
];

function setAdminStatus(message, isError = false) {
  adminStatus.textContent = message;
  adminStatus.classList.toggle("error", isError);
}

function getImageUrl(path) {
  if (path.startsWith("http://") || path.startsWith("https://")) return path;
  return supabase.storage.from("gallery").getPublicUrl(path).data.publicUrl;
}

function showPhoto(index) {
  if (photos.length === 0) return;
  activePhotoIndex = (index + photos.length) % photos.length;
  const photo = photos[activePhotoIndex];
  const transitionId = ++carouselTransitionId;

  image.classList.add("is-fading");
  title.textContent = photo.title;
  description.textContent = photo.description;
  carouselDate.textContent = photo.display_date;
  count.textContent = `${activePhotoIndex + 1} / ${photos.length}`;

  dotsContainer.querySelectorAll(".carousel-dot").forEach((dot, dotIndex) => {
    dot.setAttribute("aria-current", String(dotIndex === activePhotoIndex));
  });

  window.clearTimeout(carouselTransitionTimeout);
  carouselTransitionTimeout = window.setTimeout(() => {
    const revealPhoto = () => {
      if (transitionId !== carouselTransitionId) return;
      requestAnimationFrame(() => {
        if (transitionId === carouselTransitionId) image.classList.remove("is-fading");
      });
    };

    image.addEventListener("load", revealPhoto, { once: true });
    image.addEventListener("error", revealPhoto, { once: true });
    image.src = getImageUrl(photo.image_path);
    image.alt = photo.alt;
    if (image.complete && image.naturalWidth > 0) revealPhoto();
  }, 140);
}

function updateGalleryParallax() {
  parallaxFrame = 0;
  const photosWithParallax = document.querySelectorAll(".carousel-image, .story-cover-inner");
  if (reduceMotion.matches) {
    photosWithParallax.forEach((photo) => photo.style.removeProperty("--parallax-offset"));
    return;
  }

  photosWithParallax.forEach((photo) => {
    const bounds = photo.getBoundingClientRect();
    const distanceFromCenter = window.innerHeight / 2 - (bounds.top + bounds.height / 2);
    const offset = Math.max(-24, Math.min(24, distanceFromCenter * 0.045));
    photo.style.setProperty("--parallax-offset", `${offset.toFixed(1)}px`);
  });
}

function scheduleGalleryParallax() {
  if (parallaxFrame === 0) parallaxFrame = window.requestAnimationFrame(updateGalleryParallax);
}

function renderPhotoDots() {
  dotsContainer.replaceChildren();
  photos.forEach((photo, index) => {
    const dot = document.createElement("button");
    dot.className = "carousel-dot";
    dot.type = "button";
    dot.setAttribute("aria-label", `Mostrar foto ${index + 1}: ${photo.title}`);
    dot.setAttribute("aria-current", String(index === activePhotoIndex));
    dot.addEventListener("click", () => showPhoto(index));
    dotsContainer.append(dot);
  });
}

function renderStories() {
  storiesGrid.replaceChildren();
  stories.forEach((story, index) => {
    const cover = story.slides[0];
    if (!cover) return;
    const card = document.createElement("button");
    card.className = "story-card";
    card.type = "button";
    card.dataset.story = String(index);
    card.setAttribute("aria-label", `Abrir la historia ${story.title}`);
    card.style.setProperty("--story-cover", `url("${getImageUrl(cover.image_path)}")`);

    const ring = document.createElement("span");
    ring.className = "story-cover-ring";
    const inner = document.createElement("span");
    inner.className = "story-cover-inner";
    ring.append(inner);
    const category = document.createElement("span");
    category.className = "story-name";
    category.textContent = story.category;
    const caption = document.createElement("span");
    caption.className = "story-caption";
    caption.textContent = story.title;
    card.append(ring, category, caption);
    card.addEventListener("click", () => {
      activeStoryIndex = index;
      activeSlideIndex = 0;
      storyViewer.showModal();
      renderStory();
    });
    storiesGrid.append(card);
  });
  scheduleGalleryParallax();
}

function renderStory() {
  const story = stories[activeStoryIndex];
  if (!story || story.slides.length === 0) return;
  const slide = story.slides[activeSlideIndex];

  storyImage.classList.remove("is-changing");
  storyImage.src = getImageUrl(slide.image_path);
  storyImage.alt = slide.alt;
  storyTitle.textContent = story.title;
  storyDescription.textContent = slide.description;
  storyDate.textContent = slide.display_date;
  storyProgress.replaceChildren();

  story.slides.forEach((_, index) => {
    const segment = document.createElement("span");
    segment.className = "story-progress-segment";
    const fill = document.createElement("span");
    fill.className = "story-progress-fill";
    if (index < activeSlideIndex) fill.classList.add("is-complete");
    else if (index === activeSlideIndex) fill.classList.add("is-current");
    segment.append(fill);
    storyProgress.append(segment);
  });

  requestAnimationFrame(() => storyImage.classList.add("is-changing"));
  clearTimeout(storyTimer);
  if (storyViewer.open) storyTimer = window.setTimeout(() => moveStory(1), storyDuration);
}

function moveStory(direction) {
  const story = stories[activeStoryIndex];
  if (!story) return;
  const nextSlide = activeSlideIndex + direction;
  if (nextSlide >= 0 && nextSlide < story.slides.length) {
    activeSlideIndex = nextSlide;
  } else {
    activeStoryIndex = (activeStoryIndex + direction + stories.length) % stories.length;
    activeSlideIndex = direction > 0 ? 0 : stories[activeStoryIndex].slides.length - 1;
  }
  renderStory();
}

function addSwipeNavigation(element, onSwipeLeft, onSwipeRight) {
  let startPoint = null;
  element.addEventListener("pointerdown", (event) => {
    if (event.pointerType === "mouse" || event.target.closest("button, a")) {
      startPoint = null;
      return;
    }
    startPoint = { x: event.clientX, y: event.clientY };
  });
  element.addEventListener("pointerup", (event) => {
    if (!startPoint) return;
    const initialPoint = startPoint;
    startPoint = null;
    if (event.pointerType === "mouse" || event.target.closest("button, a")) return;
    const deltaX = event.clientX - initialPoint.x;
    const deltaY = event.clientY - initialPoint.y;
    if (Math.abs(deltaX) < 48 || Math.abs(deltaX) < Math.abs(deltaY) * 1.2) return;
    if (deltaX < 0) onSwipeLeft();
    else onSwipeRight();
  });
  element.addEventListener("pointercancel", () => {
    startPoint = null;
  });
}

function renderAdminPhotoList() {
  photoList.replaceChildren();
  for (const photo of photos) {
    const item = document.createElement("article");
    item.className = "gallery-admin-photo";
    const preview = document.createElement("img");
    preview.src = getImageUrl(photo.image_path);
    preview.alt = "";
    const name = document.createElement("strong");
    name.textContent = photo.title;
    const edit = document.createElement("button");
    edit.className = "cancel-reply";
    edit.type = "button";
    edit.textContent = "Editar";
    edit.addEventListener("click", () => editPhoto(photo));
    const remove = document.createElement("button");
    remove.className = "cancel-reply";
    remove.type = "button";
    remove.textContent = "Eliminar";
    remove.addEventListener("click", () => deletePhoto(photo));
    item.append(preview, name, edit, remove);
    photoList.append(item);
  }
}

function renderStoryOptions(selectedStoryId = storySelect.value) {
  storySelect.replaceChildren(new Option("Crear una historia nueva", ""));
  for (const story of stories) {
    storySelect.add(new Option(story.title, story.id));
  }
  storySelect.value = selectedStoryId;
  storyPhotosSelect.replaceChildren();
  for (const photo of photos) {
    storyPhotosSelect.add(new Option(photo.title, photo.id));
  }
}

function renderAdmin() {
  renderAdminPhotoList();
  renderStoryOptions();
}

async function loadGallery() {
  const { data: photoData, error: photoError } = await supabase
    .from("gallery_photos")
    .select("id, image_path, alt, title, description, display_date, created_at")
    .order("created_at", { ascending: true });
  if (photoError) throw photoError;

  const { data: storyData, error: storyError } = await supabase
    .from("gallery_stories")
    .select("id, title, category, sort_order")
    .order("sort_order", { ascending: true })
    .order("created_at", { ascending: true });
  if (storyError) throw storyError;

  const { data: relationData, error: relationError } = await supabase
    .from("gallery_story_photos")
    .select("story_id, photo_id, sort_order")
    .order("sort_order", { ascending: true });
  if (relationError) throw relationError;

  photos = photoData;
  const photosById = new Map(photos.map((photo) => [photo.id, photo]));
  stories = storyData.map((story) => ({
    ...story,
    slides: relationData
      .filter((relation) => relation.story_id === story.id)
      .map((relation) => photosById.get(relation.photo_id))
      .filter(Boolean),
  }));

  activePhotoIndex = Math.min(activePhotoIndex, Math.max(photos.length - 1, 0));
  renderPhotoDots();
  renderStories();
  if (photos.length > 0) showPhoto(activePhotoIndex);
  else {
    title.textContent = "Aún no hay fotos";
    description.textContent = "Pronto habrá nuevos recuerdos para compartir.";
    carouselDate.textContent = "";
    image.removeAttribute("src");
    count.textContent = "0 / 0";
  }
  renderAdmin();
}

function resetPhotoForm() {
  photoForm.reset();
  photoIdInput.value = "";
  photoFileInput.required = true;
  photoFormTitle.textContent = "Agregar una foto";
  photoSaveButton.textContent = "Guardar foto";
  photoCancelButton.hidden = true;
}

function editPhoto(photo) {
  photoIdInput.value = photo.id;
  photoTitleInput.value = photo.title;
  photoAltInput.value = photo.alt;
  photoDescriptionInput.value = photo.description;
  photoDateInput.value = photo.display_date;
  photoFileInput.required = false;
  photoFormTitle.textContent = "Editar foto";
  photoSaveButton.textContent = "Guardar cambios";
  photoCancelButton.hidden = false;
  photoForm.scrollIntoView({ behavior: "smooth", block: "center" });
}

async function storeImage(file) {
  if (!file) return null;
  if (file.size > 10 * 1024 * 1024) throw new Error("La imagen supera el límite de 10 MB.");
  if (!["image/jpeg", "image/png", "image/webp", "image/gif"].includes(file.type)) {
    throw new Error("Elige una imagen JPG, PNG, WebP o GIF.");
  }
  const extension = {
    "image/jpeg": "jpg",
    "image/png": "png",
    "image/webp": "webp",
    "image/gif": "gif",
  }[file.type];
  const path = `${currentUser.id}/${crypto.randomUUID()}.${extension}`;
  const { error } = await supabase.storage.from("gallery").upload(path, file, {
    cacheControl: "3600",
    contentType: file.type,
    upsert: false,
  });
  if (error) throw error;
  return path;
}

async function removeStoredImage(path) {
  if (path.startsWith("http://") || path.startsWith("https://")) return;
  const { error } = await supabase.storage.from("gallery").remove([path]);
  if (error) throw error;
}

async function deletePhoto(photo) {
  if (!window.confirm(`¿Eliminar la foto "${photo.title}"? También se quitará de las historias donde aparece.`)) return;
  setAdminStatus("Eliminando foto…");
  const { error } = await supabase.from("gallery_photos").delete().eq("id", photo.id);
  if (error) {
    setAdminStatus(`No se pudo eliminar la foto: ${error.message}`, true);
    return;
  }
  try {
    await removeStoredImage(photo.image_path);
  } catch (storageError) {
    setAdminStatus(`La foto se quitó de la galería, pero no se pudo borrar el archivo: ${storageError.message}`, true);
    await loadGallery();
    return;
  }
  await loadGallery();
  setAdminStatus("Foto eliminada.");
}

photoForm.addEventListener("submit", async (event) => {
  event.preventDefault();
  const photoId = photoIdInput.value;
  const existingPhoto = photos.find((photo) => photo.id === photoId);
  let newImagePath;
  let photoSaved = false;
  photoSaveButton.disabled = true;
  setAdminStatus(photoId ? "Guardando cambios…" : "Subiendo foto…");
  try {
    newImagePath = await storeImage(photoFileInput.files[0]);
    const photo = {
      title: photoTitleInput.value.trim(),
      alt: photoAltInput.value.trim(),
      description: photoDescriptionInput.value.trim(),
      display_date: photoDateInput.value.trim(),
    };
    if (newImagePath) photo.image_path = newImagePath;
    if (!existingPhoto) {
      photo.image_path = newImagePath;
      photo.created_by = currentUser.id;
    }

    const query = existingPhoto
      ? supabase.from("gallery_photos").update(photo).eq("id", photoId)
      : supabase.from("gallery_photos").insert(photo);
    const { error } = await query;
    if (error) throw error;
    photoSaved = true;

    resetPhotoForm();
    await loadGallery();
    setAdminStatus(existingPhoto ? "Foto actualizada." : "Foto publicada.");
    if (newImagePath && existingPhoto) {
      try {
        await removeStoredImage(existingPhoto.image_path);
      } catch (storageError) {
        setAdminStatus(`La foto se guardó, pero no se pudo borrar la imagen anterior: ${storageError.message}`, true);
      }
    }
  } catch (error) {
    if (newImagePath && !photoSaved) {
      const { error: cleanupError } = await supabase.storage.from("gallery").remove([newImagePath]);
      if (cleanupError) console.error("No se pudo limpiar la imagen tras un error:", cleanupError);
    }
    if (photoSaved) {
      setAdminStatus(`La foto se guardó, pero no se pudo actualizar la galería: ${error.message}`, true);
    } else {
      setAdminStatus(`No se pudo guardar la foto: ${error.message}`, true);
    }
  } finally {
    photoSaveButton.disabled = false;
  }
});

photoCancelButton.addEventListener("click", resetPhotoForm);

function loadSelectedStory() {
  const story = stories.find((item) => item.id === storySelect.value);
  storyDeleteButton.hidden = !story;
  storyFormTitle.textContent = story ? "Editar historia" : "Crear o editar historia";
  storyNameInput.value = story?.title ?? "";
  storyCategoryInput.value = story?.category ?? "";
  const slideIds = new Set(story?.slides.map((slide) => slide.id) ?? []);
  for (const option of storyPhotosSelect.options) option.selected = slideIds.has(option.value);
  storySaveButton.textContent = story ? "Guardar cambios" : "Crear historia";
}

storySelect.addEventListener("change", loadSelectedStory);

storyForm.addEventListener("submit", async (event) => {
  event.preventDefault();
  const storyId = storySelect.value;
  const selectedPhotoIds = [...storyPhotosSelect.selectedOptions].map((option) => option.value);
  if (selectedPhotoIds.length === 0) {
    setAdminStatus("Selecciona al menos una foto para la historia.", true);
    return;
  }
  storySaveButton.disabled = true;
  setAdminStatus(storyId ? "Guardando historia…" : "Creando historia…");
  try {
    const storyData = {
      title: storyNameInput.value.trim(),
      category: storyCategoryInput.value.trim(),
      sort_order: storyId
        ? stories.find((story) => story.id === storyId).sort_order
        : stories.length,
    };
    if (!storyId) storyData.created_by = currentUser.id;
    let savedStoryId = storyId;
    if (storyId) {
      const { error } = await supabase.from("gallery_stories").update(storyData).eq("id", storyId);
      if (error) throw error;
    } else {
      const { data, error } = await supabase.from("gallery_stories").insert(storyData).select("id").single();
      if (error) throw error;
      savedStoryId = data.id;
    }

    const { error: deleteError } = await supabase
      .from("gallery_story_photos")
      .delete()
      .eq("story_id", savedStoryId);
    if (deleteError) throw deleteError;
    const relations = selectedPhotoIds.map((photoId, sortOrder) => ({
      story_id: savedStoryId,
      photo_id: photoId,
      sort_order: sortOrder,
    }));
    const { error: insertError } = await supabase.from("gallery_story_photos").insert(relations);
    if (insertError) throw insertError;
    await loadGallery();
    storySelect.value = savedStoryId;
    loadSelectedStory();
    setAdminStatus("Historia guardada.");
  } catch (error) {
    setAdminStatus(`No se pudo guardar la historia: ${error.message}`, true);
  } finally {
    storySaveButton.disabled = false;
  }
});

storyDeleteButton.addEventListener("click", async () => {
  const story = stories.find((item) => item.id === storySelect.value);
  if (!story || !window.confirm(`¿Eliminar la historia "${story.title}"?`)) return;
  storyDeleteButton.disabled = true;
  setAdminStatus("Eliminando historia…");
  const { error } = await supabase.from("gallery_stories").delete().eq("id", story.id);
  storyDeleteButton.disabled = false;
  if (error) {
    setAdminStatus(`No se pudo eliminar la historia: ${error.message}`, true);
    return;
  }
  await loadGallery();
  storySelect.value = "";
  loadSelectedStory();
  setAdminStatus("Historia eliminada.");
});

async function updateAdminAccess(user) {
  currentUser = user;
  if (!user) {
    adminPanel.hidden = true;
    return;
  }
  const { data, error } = await supabase
    .from("profiles")
    .select("is_admin")
    .eq("user_id", user.id)
    .single();
  if (error) {
    console.error("No se pudo verificar el permiso de administrador:", error);
    adminPanel.hidden = true;
    return;
  }
  adminPanel.hidden = !data.is_admin;
  if (data.is_admin) setAdminStatus("Sesión de administrador activa.");
}

document.querySelector(".carousel-control-previous").addEventListener("click", () => {
  showPhoto(activePhotoIndex - 1);
});
document.querySelector(".carousel-control-next").addEventListener("click", () => {
  showPhoto(activePhotoIndex + 1);
});
document.querySelector(".story-viewer-close").addEventListener("click", () => storyViewer.close());
storyViewer.addEventListener("close", () => {
  clearTimeout(storyTimer);
  storyImage.classList.remove("is-changing");
});
document.querySelector(".story-viewer-previous").addEventListener("click", () => moveStory(-1));
document.querySelector(".story-viewer-next").addEventListener("click", () => moveStory(1));
storyViewer.addEventListener("click", (event) => {
  if (event.target === storyViewer) storyViewer.close();
});
storyViewer.addEventListener("keydown", (event) => {
  if (event.key === "ArrowLeft") moveStory(-1);
  if (event.key === "ArrowRight") moveStory(1);
});
addSwipeNavigation(carousel, () => showPhoto(activePhotoIndex + 1), () => showPhoto(activePhotoIndex - 1));
addSwipeNavigation(storyViewer, () => moveStory(1), () => moveStory(-1));
window.addEventListener("scroll", scheduleGalleryParallax, { passive: true });
window.addEventListener("resize", scheduleGalleryParallax);
reduceMotion.addEventListener("change", scheduleGalleryParallax);
renderPhotoDots();
renderStories();
showPhoto(activePhotoIndex);
scheduleGalleryParallax();
window.addEventListener("community:session-changed", (event) => {
  updateAdminAccess(event.detail.user);
});

if (isSupabaseConfigured()) {
  try {
    supabase = await getSupabaseClient();
    const { data: sessionData, error: sessionError } = await supabase.auth.getSession();
    if (sessionError) throw sessionError;
    supabase.auth.onAuthStateChange((_event, session) => {
      window.setTimeout(() => updateAdminAccess(session?.user ?? null), 0);
    });
    await updateAdminAccess(sessionData.session?.user ?? null);
    await loadGallery();
  } catch (error) {
    console.error("No se pudo cargar la galería desde Supabase:", error);
    setAdminStatus(`No se pudo conectar la galería: ${error.message}`, true);
  }
} else {
  setAdminStatus("Configura Supabase para administrar las fotos.");
}
