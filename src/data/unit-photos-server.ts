import { getDbUnitPhotos } from "./db.ts";
import { getUnitPhotos, getUnitCover, getUnitCoverThumb } from "./unit-photos.ts";
import type { UnitPhoto } from "./unit-photos.ts";
import { getUnitsFromDb } from "./units-server.ts";

export async function getUnitPhotosWithDb(unitId: string): Promise<UnitPhoto[]> {
  try {
    const dbPhotos = await getDbUnitPhotos(unitId);
    if (dbPhotos && dbPhotos.length > 0) {
      return dbPhotos.map((p) => ({
        type: p.type || "photo",
        url: p.url,
        thumb: p.thumb,
        youtubeId: p.youtubeId,
      }));
    }
  } catch {}
  return getUnitPhotos(unitId);
}

export async function getUnitCoverWithDb(unitId: string): Promise<string | null> {
  try {
    const dbPhotos = await getDbUnitPhotos(unitId);
    if (dbPhotos && dbPhotos.length > 0) {
      const cover = dbPhotos.find((p) => p.isCover) ?? dbPhotos[0];
      return cover!.url;
    }
  } catch {}
  return getUnitCover(unitId);
}

export async function getAllBestPhotos(limit = 12): Promise<string[]> {
  const units = await getUnitsFromDb();
  const active = units.filter((u) => u.active);
  const allPhotos: { url: string; isCover: boolean }[] = [];

  await Promise.all(active.map(async (u) => {
    try {
      const dbPhotos = await getDbUnitPhotos(u.id);
      if (dbPhotos && dbPhotos.length > 0) {
        for (const p of dbPhotos) {
          if (p.type === "photo" || !p.type) {
            allPhotos.push({ url: p.url, isCover: !!p.isCover });
          }
        }
      }
    } catch {}
  }));

  if (allPhotos.length === 0) return [];

  const covers = allPhotos.filter((p) => p.isCover);
  const others = allPhotos.filter((p) => !p.isCover);

  for (let i = covers.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [covers[i], covers[j]] = [covers[j]!, covers[i]!];
  }
  for (let i = others.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [others[i], others[j]] = [others[j]!, others[i]!];
  }

  const result = [...covers, ...others].slice(0, limit).map((p) => p.url);
  return result;
}

export async function getUnitCoverThumbWithDb(unitId: string): Promise<string | null> {
  try {
    const dbPhotos = await getDbUnitPhotos(unitId);
    if (dbPhotos && dbPhotos.length > 0) {
      const cover = dbPhotos.find((p) => p.isCover) ?? dbPhotos[0];
      return cover!.thumb;
    }
  } catch {}
  return getUnitCoverThumb(unitId);
}
