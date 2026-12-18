import {
  collection,
  deleteDoc,
  doc,
  onSnapshot,
  orderBy,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
  writeBatch,
  type Timestamp,
  type Unsubscribe,
} from 'firebase/firestore';
import {
  CAPABILITIES,
  DEFAULT_SITE_CONFIG,
  DESIGN_PROJECTS,
  UGC_REELS,
} from '../data/portfolioData';
import {
  auth,
  db,
  ensureFreshAdminToken,
  getFirebaseErrorCode,
  handleFirestoreError,
  OperationType,
} from '../lib/firebase';
import type {
  CapabilityItem,
  CustomSection,
  DesignProject,
  InquiryFormData,
  InquiryStatus,
  MediaItem,
  ProjectInquiryRecord,
  SiteConfig,
  UgcReel,
} from '../types/portfolio';
import {
  createSlugId,
  sanitizeCapabilityPayload,
  sanitizeCustomSectionPayload,
  sanitizeDesignProjectPayload,
  sanitizeMediaItemPayload,
  sanitizeSiteConfig,
  sanitizeUgcReelPayload,
} from '../utils/cmsUtils';
import type { PortfolioBackupPayload } from '../utils/adminContentLogic';
import { validateDeviceMediaFile, type MediaKind } from '../utils/mediaValidation';

/**
 * Executes an admin Firestore mutation with automatic JWT freshness validation.
 * If the cached Auth token has a stale `email_verified: false` claim (e.g. right
 * after email verification), forces `getIdToken(true)` and retries cleanly once.
 */
async function runAdminWrite<T>(
  operationType: OperationType,
  path: string,
  action: () => Promise<T>,
): Promise<T> {
  await ensureFreshAdminToken(false);
  try {
    return await action();
  } catch (error) {
    const code = getFirebaseErrorCode(error);
    const isPermissionError =
      code === 'permission-denied' ||
      (error instanceof Error && error.message.toLowerCase().includes('insufficient permissions'));

    if (isPermissionError) {
      const refreshed = await ensureFreshAdminToken(true);
      if (refreshed) {
        try {
          return await action();
        } catch (retryError) {
          handleFirestoreError(retryError, operationType, path);
        }
      }
    }

    handleFirestoreError(error, operationType, path);
  }
}

export function subscribeSiteConfig(
  onData: (config: SiteConfig | null) => void,
): Unsubscribe {
  const path = 'site_config/main';
  return onSnapshot(
    doc(db, 'site_config', 'main'),
    (snap) => {
      if (!snap.exists()) {
        onData(null);
        return;
      }
      onData(sanitizeSiteConfig(snap.data() as Partial<SiteConfig>));
    },
    (error) => {
      handleFirestoreError(error, OperationType.GET, path);
    },
  );
}

export function subscribeUgcReels(onData: (reels: UgcReel[] | null) => void): Unsubscribe {
  const path = 'ugc_reels';
  const q = query(collection(db, path), where('sortOrder', '>=', 0), orderBy('sortOrder', 'asc'));
  return onSnapshot(
    q,
    (snap) => {
      if (snap.empty) {
        onData(null);
        return;
      }
      const list: UgcReel[] = snap.docs.map((docSnap) => ({
        id: docSnap.id,
        ...(docSnap.data() as Omit<UgcReel, 'id'>),
      }));
      onData(list);
    },
    (error) => {
      handleFirestoreError(error, OperationType.LIST, path);
    },
  );
}

export function subscribeDesignProjects(
  onData: (projects: DesignProject[] | null) => void,
): Unsubscribe {
  const path = 'design_projects';
  const q = query(collection(db, path), where('sortOrder', '>=', 0), orderBy('sortOrder', 'asc'));
  return onSnapshot(
    q,
    (snap) => {
      if (snap.empty) {
        onData(null);
        return;
      }
      const list: DesignProject[] = snap.docs.map((docSnap) => ({
        id: docSnap.id,
        ...(docSnap.data() as Omit<DesignProject, 'id'>),
      }));
      onData(list);
    },
    (error) => {
      handleFirestoreError(error, OperationType.LIST, path);
    },
  );
}

export function subscribeCapabilities(
  onData: (items: CapabilityItem[] | null) => void,
): Unsubscribe {
  const path = 'capabilities';
  const q = query(collection(db, path), where('sortOrder', '>=', 0), orderBy('sortOrder', 'asc'));
  return onSnapshot(
    q,
    (snap) => {
      if (snap.empty) {
        onData(null);
        return;
      }
      const list: CapabilityItem[] = snap.docs.map((docSnap) => ({
        id: docSnap.id,
        ...(docSnap.data() as Omit<CapabilityItem, 'id'>),
      }));
      onData(list);
    },
    (error) => {
      handleFirestoreError(error, OperationType.LIST, path);
    },
  );
}

export function subscribeCustomSections(
  isAdmin: boolean,
  onData: (sections: CustomSection[]) => void,
): Unsubscribe {
  const path = 'custom_sections';
  const q = isAdmin
    ? query(collection(db, path))
    : query(collection(db, path), where('isVisible', '==', true));

  return onSnapshot(
    q,
    (snap) => {
      const list: CustomSection[] = snap.docs
        .map((docSnap) => ({
          id: docSnap.id,
          ...(docSnap.data() as Omit<CustomSection, 'id'>),
        }))
        .sort((a, b) => (a.sortOrder ?? 0) - (b.sortOrder ?? 0));
      onData(list);
    },
    (error) => {
      handleFirestoreError(error, OperationType.LIST, path);
    },
  );
}

export function subscribeInquiries(
  onData: (inquiries: ProjectInquiryRecord[]) => void,
): Unsubscribe {
  const path = 'inquiries';
  const q = query(collection(db, path), where('status', 'in', ['new', 'reviewed', 'replied']));
  return onSnapshot(
    q,
    (snap) => {
      const list: ProjectInquiryRecord[] = snap.docs
        .map((docSnap) => {
          const data = docSnap.data() as {
            name: string;
            email: string;
            projectType: ProjectInquiryRecord['projectType'];
            message: string;
            status: InquiryStatus;
            createdAt?: Timestamp;
          };
          return {
            id: docSnap.id,
            name: data.name,
            email: data.email,
            projectType: data.projectType,
            message: data.message,
            status: data.status,
            createdAtMs: data.createdAt?.toMillis?.() ?? Date.now(),
          };
        })
        .sort((a, b) => b.createdAtMs - a.createdAtMs);
      onData(list);
    },
    (error) => {
      handleFirestoreError(error, OperationType.LIST, path);
    },
  );
}

export async function saveSiteConfig(config: SiteConfig): Promise<void> {
  const path = 'site_config/main';
  const clean = sanitizeSiteConfig(config);
  await runAdminWrite(OperationType.WRITE, path, () =>
    setDoc(doc(db, 'site_config', 'main'), {
      ...clean,
      updatedAt: serverTimestamp(),
    }),
  );
}

export async function saveUgcReel(
  reel: Omit<UgcReel, 'id'> & { id?: string },
  sortOrder = 0,
): Promise<string> {
  const id = reel.id || createSlugId('reel', reel.title);
  const path = `ugc_reels/${id}`;
  const clean = sanitizeUgcReelPayload(reel, sortOrder);
  return runAdminWrite(OperationType.WRITE, path, async () => {
    await setDoc(doc(db, 'ugc_reels', id), {
      ...clean,
      updatedAt: serverTimestamp(),
    });
    return id;
  });
}

export async function deleteUgcReel(id: string): Promise<void> {
  const path = `ugc_reels/${id}`;
  await runAdminWrite(OperationType.DELETE, path, () => deleteDoc(doc(db, 'ugc_reels', id)));
}

export async function saveDesignProject(
  project: Omit<DesignProject, 'id'> & { id?: string },
  sortOrder = 0,
): Promise<string> {
  const id = project.id || createSlugId('design', project.title);
  const path = `design_projects/${id}`;
  const clean = sanitizeDesignProjectPayload(project, sortOrder);
  return runAdminWrite(OperationType.WRITE, path, async () => {
    await setDoc(doc(db, 'design_projects', id), {
      ...clean,
      updatedAt: serverTimestamp(),
    });
    return id;
  });
}

export async function deleteDesignProject(id: string): Promise<void> {
  const path = `design_projects/${id}`;
  await runAdminWrite(OperationType.DELETE, path, () =>
    deleteDoc(doc(db, 'design_projects', id)),
  );
}

export async function saveCapability(
  cap: Omit<CapabilityItem, 'id'> & { id?: string },
  sortOrder = 0,
): Promise<string> {
  const id = cap.id || createSlugId('cap', cap.title);
  const path = `capabilities/${id}`;
  const clean = sanitizeCapabilityPayload(cap, sortOrder);
  return runAdminWrite(OperationType.WRITE, path, async () => {
    await setDoc(doc(db, 'capabilities', id), {
      ...clean,
      updatedAt: serverTimestamp(),
    });
    return id;
  });
}

export async function deleteCapability(id: string): Promise<void> {
  const path = `capabilities/${id}`;
  await runAdminWrite(OperationType.DELETE, path, () => deleteDoc(doc(db, 'capabilities', id)));
}

export async function saveCustomSection(
  section: Omit<CustomSection, 'id'> & { id?: string },
  sortOrder = 0,
): Promise<string> {
  const id = section.id || createSlugId('section', section.heading);
  const path = `custom_sections/${id}`;
  const clean = sanitizeCustomSectionPayload(section, sortOrder);
  return runAdminWrite(OperationType.WRITE, path, async () => {
    await setDoc(doc(db, 'custom_sections', id), {
      ...clean,
      updatedAt: serverTimestamp(),
    });
    return id;
  });
}

export async function deleteCustomSection(id: string): Promise<void> {
  const path = `custom_sections/${id}`;
  await runAdminWrite(OperationType.DELETE, path, () =>
    deleteDoc(doc(db, 'custom_sections', id)),
  );
}

export async function submitProjectInquiry(data: InquiryFormData): Promise<string> {
  const id = createSlugId('inq', data.name);
  const path = `inquiries/${id}`;
  try {
    await setDoc(doc(db, 'inquiries', id), {
      name: data.name.trim().slice(0, 120),
      email: data.email.trim().slice(0, 180),
      projectType: data.projectType,
      message: data.message.trim().slice(0, 2000),
      status: 'new',
      createdAt: serverTimestamp(),
    });
    return id;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function updateInquiryStatus(id: string, status: InquiryStatus): Promise<void> {
  const path = `inquiries/${id}`;
  await runAdminWrite(OperationType.UPDATE, path, () =>
    updateDoc(doc(db, 'inquiries', id), { status }),
  );
}

export async function deleteInquiry(id: string): Promise<void> {
  const path = `inquiries/${id}`;
  await runAdminWrite(OperationType.DELETE, path, () => deleteDoc(doc(db, 'inquiries', id)));
}

/**
 * Seeds default portfolio collections into Firestore when the admin initializes cloud CMS.
 */
export async function seedDefaultPortfolioToCloud(): Promise<void> {
  const path = 'batch/seed';
  await runAdminWrite(OperationType.WRITE, path, async () => {
    const batch = writeBatch(db);
    batch.set(doc(db, 'site_config', 'main'), {
      ...sanitizeSiteConfig({ ...DEFAULT_SITE_CONFIG, deletedDefaultDesignIds: [] }),
      updatedAt: serverTimestamp(),
    });
    UGC_REELS.forEach((reel, idx) => {
      batch.set(doc(db, 'ugc_reels', reel.id), {
        ...sanitizeUgcReelPayload(reel, idx),
        updatedAt: serverTimestamp(),
      });
    });
    DESIGN_PROJECTS.forEach((project, idx) => {
      batch.set(doc(db, 'design_projects', project.id), {
        ...sanitizeDesignProjectPayload(project, idx),
        updatedAt: serverTimestamp(),
      });
    });
    CAPABILITIES.forEach((cap, idx) => {
      const capId = cap.id || `cap-${idx + 1}`;
      batch.set(doc(db, 'capabilities', capId), {
        ...sanitizeCapabilityPayload(cap, idx),
        updatedAt: serverTimestamp(),
      });
    });
    await batch.commit();
  });
}

export async function batchSaveDesignProjects(projects: DesignProject[]): Promise<void> {
  if (projects.length === 0) return;
  const path = 'batch/design_projects';
  await runAdminWrite(OperationType.WRITE, path, async () => {
    const batch = writeBatch(db);
    projects.forEach((proj, idx) => {
      const id = proj.id || createSlugId('design', proj.title);
      batch.set(doc(db, 'design_projects', id), {
        ...sanitizeDesignProjectPayload(proj, proj.sortOrder ?? idx),
        updatedAt: serverTimestamp(),
      });
    });
    await batch.commit();
  });
}

export async function batchDeleteDesignProjects(ids: string[]): Promise<void> {
  if (ids.length === 0) return;
  const path = 'batch/design_projects_delete';
  await runAdminWrite(OperationType.DELETE, path, async () => {
    const batch = writeBatch(db);
    ids.forEach((id) => {
      if (id) batch.delete(doc(db, 'design_projects', id));
    });
    await batch.commit();
  });
}

export async function batchSaveUgcReels(reels: UgcReel[]): Promise<void> {
  if (reels.length === 0) return;
  const path = 'batch/ugc_reels';
  await runAdminWrite(OperationType.WRITE, path, async () => {
    const batch = writeBatch(db);
    reels.forEach((reel, idx) => {
      const id = reel.id || createSlugId('reel', reel.title);
      batch.set(doc(db, 'ugc_reels', id), {
        ...sanitizeUgcReelPayload({ ...reel, sortOrder: idx }, idx),
        updatedAt: serverTimestamp(),
      });
    });
    await batch.commit();
  });
}

export async function batchSaveCapabilities(caps: CapabilityItem[]): Promise<void> {
  if (caps.length === 0) return;
  const path = 'batch/capabilities';
  await runAdminWrite(OperationType.WRITE, path, async () => {
    const batch = writeBatch(db);
    caps.forEach((cap, idx) => {
      const id = cap.id || createSlugId('cap', cap.title);
      batch.set(doc(db, 'capabilities', id), {
        ...sanitizeCapabilityPayload({ ...cap, sortOrder: idx }, idx),
        updatedAt: serverTimestamp(),
      });
    });
    await batch.commit();
  });
}

export async function batchMarkInquiriesStatus(
  ids: string[],
  status: InquiryStatus,
): Promise<void> {
  if (ids.length === 0) return;
  const path = 'batch/inquiries_status';
  await runAdminWrite(OperationType.UPDATE, path, async () => {
    const batch = writeBatch(db);
    ids.forEach((id) => {
      if (id) batch.update(doc(db, 'inquiries', id), { status });
    });
    await batch.commit();
  });
}

export async function importPortfolioBackupToCloud(backup: PortfolioBackupPayload): Promise<void> {
  const path = 'batch/import_backup';
  await runAdminWrite(OperationType.WRITE, path, async () => {
    const batch = writeBatch(db);
    batch.set(doc(db, 'site_config', 'main'), {
      ...sanitizeSiteConfig(backup.siteConfig),
      updatedAt: serverTimestamp(),
    });
    backup.ugcReels.slice(0, 40).forEach((reel, idx) => {
      const id = reel.id || createSlugId('reel', reel.title);
      batch.set(doc(db, 'ugc_reels', id), {
        ...sanitizeUgcReelPayload(reel, idx),
        updatedAt: serverTimestamp(),
      });
    });
    backup.designProjects.slice(0, 80).forEach((proj, idx) => {
      const id = proj.id || createSlugId('design', proj.title);
      batch.set(doc(db, 'design_projects', id), {
        ...sanitizeDesignProjectPayload(proj, idx),
        updatedAt: serverTimestamp(),
      });
    });
    backup.capabilities.slice(0, 20).forEach((cap, idx) => {
      const id = cap.id || createSlugId('cap', cap.title);
      batch.set(doc(db, 'capabilities', id), {
        ...sanitizeCapabilityPayload(cap, idx),
        updatedAt: serverTimestamp(),
      });
    });
    backup.customSections.slice(0, 25).forEach((sec, idx) => {
      const id = sec.id || createSlugId('section', sec.heading);
      batch.set(doc(db, 'custom_sections', id), {
        ...sanitizeCustomSectionPayload(sec, idx),
        updatedAt: serverTimestamp(),
      });
    });
    await batch.commit();
  });
}

export function subscribeMediaLibrary(onData: (items: MediaItem[]) => void): Unsubscribe {
  const path = 'media_library';
  const q = query(collection(db, path), where('kind', 'in', ['image', 'video']));
  return onSnapshot(
    q,
    (snap) => {
      const list: MediaItem[] = snap.docs
        .map((docSnap) => {
          const data = docSnap.data() as Omit<MediaItem, 'id' | 'createdAtMs'> & {
            createdAt?: Timestamp;
          };
          return {
            id: docSnap.id,
            kind: data.kind,
            title: data.title,
            description: data.description || '',
            tags: Array.isArray(data.tags) ? data.tags : [],
            url: data.url,
            storageKey: data.storageKey,
            mimeType: data.mimeType,
            extension: data.extension,
            sizeBytes: Number(data.sizeBytes) || 0,
            width: typeof data.width === 'number' ? data.width : undefined,
            height: typeof data.height === 'number' ? data.height : undefined,
            durationSeconds:
              typeof data.durationSeconds === 'number' ? data.durationSeconds : undefined,
            originalName: data.originalName,
            usedIn: Array.isArray(data.usedIn) ? data.usedIn : [],
            uploadedByUid: data.uploadedByUid,
            uploadedByEmail: data.uploadedByEmail,
            createdAtMs: data.createdAt?.toMillis?.() ?? Date.now(),
          };
        })
        .sort((a, b) => b.createdAtMs - a.createdAtMs);
      onData(list);
    },
    (error) => {
      handleFirestoreError(error, OperationType.LIST, path);
    },
  );
}

async function probeLocalMediaMetadata(
  file: File,
  kind: MediaKind,
): Promise<{ width?: number; height?: number; durationSeconds?: number }> {
  if (typeof window === 'undefined' || typeof URL.createObjectURL !== 'function') {
    return {};
  }
  const objectUrl = URL.createObjectURL(file);
  try {
    if (kind === 'image') {
      return await new Promise((resolve) => {
        const img = new Image();
        const timer = window.setTimeout(() => resolve({}), 2500);
        img.onload = () => {
          window.clearTimeout(timer);
          resolve({
            width: img.naturalWidth || undefined,
            height: img.naturalHeight || undefined,
          });
        };
        img.onerror = () => {
          window.clearTimeout(timer);
          resolve({});
        };
        img.src = objectUrl;
      });
    }
    return await new Promise((resolve) => {
      const video = document.createElement('video');
      const timer = window.setTimeout(() => resolve({}), 3000);
      video.preload = 'metadata';
      video.onloadedmetadata = () => {
        window.clearTimeout(timer);
        resolve({
          width: video.videoWidth || undefined,
          height: video.videoHeight || undefined,
          durationSeconds: Number.isFinite(video.duration) ? video.duration : undefined,
        });
      };
      video.onerror = () => {
        window.clearTimeout(timer);
        resolve({});
      };
      video.src = objectUrl;
    });
  } finally {
    URL.revokeObjectURL(objectUrl);
  }
}

export async function uploadDeviceMediaFileToServer(
  file: File,
  options?: {
    expectedKind?: MediaKind | 'any';
    title?: string;
    description?: string;
    tags?: string[];
    usedIn?: string[];
    onProgress?: (percent: number) => void;
    signal?: AbortSignal;
  },
): Promise<MediaItem> {
  const validation = validateDeviceMediaFile(file, {
    expectedKind: options?.expectedKind ?? 'any',
  });
  if (!validation.ok || !validation.kind) {
    throw new Error(validation.reason || 'Unsupported file.');
  }

  const isFresh = await ensureFreshAdminToken(false);
  const currentUser = auth.currentUser;
  if (!isFresh || !currentUser) {
    throw new Error('Verified Admin session required to upload media.');
  }
  const idToken = await currentUser.getIdToken(false);

  const probedMeta = await probeLocalMediaMetadata(file, validation.kind);

  const serverResponse = await new Promise<{
    media: {
      kind: MediaKind;
      url: string;
      storageKey: string;
      mimeType: string;
      extension: string;
      sizeBytes: number;
      originalName: string;
      uploadedByUid: string;
      uploadedByEmail: string;
    };
  }>((resolve, reject) => {
    const xhr = new XMLHttpRequest();
    xhr.open('POST', '/api/media/upload');
    xhr.setRequestHeader('Authorization', `Bearer ${idToken}`);

    if (options?.signal) {
      if (options.signal.aborted) {
        reject(new Error('Upload cancelled.'));
        return;
      }
      options.signal.addEventListener('abort', () => xhr.abort(), { once: true });
    }

    xhr.upload.onprogress = (ev) => {
      if (ev.lengthComputable && options?.onProgress) {
        const pct = Math.min(99, Math.max(1, Math.round((ev.loaded / ev.total) * 100)));
        options.onProgress(pct);
      }
    };

    xhr.onerror = () => {
      reject(new Error('Network error while uploading file to server.'));
    };

    xhr.onabort = () => {
      reject(new Error('Upload cancelled.'));
    };

    xhr.onload = () => {
      let data: { error?: string; media?: unknown } = {};
      try {
        data = JSON.parse(xhr.responseText || '{}');
      } catch {
        // Non-JSON response
      }
      if (xhr.status >= 200 && xhr.status < 300 && data.media) {
        options?.onProgress?.(100);
        resolve(data as { media: never });
      } else {
        reject(new Error(data.error || `Server rejected upload (${xhr.status}).`));
      }
    };

    const formData = new FormData();
    formData.append('expectedKind', options?.expectedKind ?? 'any');
    formData.append('file', file);
    xhr.send(formData);
  });

  const baseName = file.name.replace(/\.[^.]+$/, '').replace(/[_-]+/g, ' ').trim();
  const id = createSlugId(serverResponse.media.kind, options?.title || baseName || 'media');
  const docPath = `media_library/${id}`;

  const clean = sanitizeMediaItemPayload({
    kind: serverResponse.media.kind,
    title: options?.title || baseName || 'Uploaded Media',
    description: options?.description || '',
    tags: options?.tags || [],
    url: serverResponse.media.url,
    storageKey: serverResponse.media.storageKey,
    mimeType: serverResponse.media.mimeType,
    extension: serverResponse.media.extension,
    sizeBytes: serverResponse.media.sizeBytes,
    width: probedMeta.width,
    height: probedMeta.height,
    durationSeconds: probedMeta.durationSeconds,
    originalName: serverResponse.media.originalName,
    usedIn: options?.usedIn || [],
    uploadedByUid: currentUser.uid,
    uploadedByEmail: currentUser.email || serverResponse.media.uploadedByEmail,
  });

  await runAdminWrite(OperationType.CREATE, docPath, () =>
    setDoc(doc(db, 'media_library', id), {
      ...clean,
      createdAt: serverTimestamp(),
    }),
  );

  return {
    id,
    ...clean,
    createdAtMs: Date.now(),
  };
}

export async function updateMediaItemMetadata(
  id: string,
  patch: { title: string; description: string; tags: string[]; usedIn?: string[] },
): Promise<void> {
  const path = `media_library/${id}`;
  await runAdminWrite(OperationType.UPDATE, path, () =>
    updateDoc(doc(db, 'media_library', id), {
      title: patch.title.trim().slice(0, 140) || 'Uploaded Media',
      description: patch.description.trim().slice(0, 600),
      tags: patch.tags.map((t) => t.trim().slice(0, 40)).filter(Boolean).slice(0, 12),
      ...(Array.isArray(patch.usedIn)
        ? { usedIn: patch.usedIn.map((u) => u.trim().slice(0, 80)).filter(Boolean).slice(0, 20) }
        : {}),
    }),
  );
}

export async function deleteMediaItem(item: MediaItem): Promise<void> {
  const path = `media_library/${item.id}`;
  await runAdminWrite(OperationType.DELETE, path, () =>
    deleteDoc(doc(db, 'media_library', item.id)),
  );
  try {
    const token = await auth.currentUser?.getIdToken(false);
    if (token && item.storageKey) {
      await fetch(`/api/media/file/${encodeURIComponent(item.storageKey)}`, {
        method: 'DELETE',
        headers: { Authorization: `Bearer ${token}` },
      });
    }
  } catch {
    // Non-blocking cleanup error after Firestore doc removed
  }
}
