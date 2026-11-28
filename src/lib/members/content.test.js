import { describe, expect, it } from "vitest";
import {
  formatFileSize,
  hasMemberAccess,
  isMemberFilePath,
  materialRow,
  memberFilePath,
  normalizeMemberUrl,
  postRow,
  unreadPostCount,
  videoEmbed
} from "@/lib/members/content";

describe("normalizeMemberUrl", () => {
  it("accepts https and upgrades http", () => {
    expect(normalizeMemberUrl("youtube.com/watch?v=abc")).toBe("https://youtube.com/watch?v=abc");
    expect(normalizeMemberUrl("http://site.com/a")).toBe("https://site.com/a");
  });

  it("rejects anything else", () => {
    expect(normalizeMemberUrl("javascript:alert(1)")).toBeNull();
    expect(normalizeMemberUrl("ftp://x.com")).toBeNull();
    expect(normalizeMemberUrl("")).toBeNull();
    expect(normalizeMemberUrl("receita")).toBeNull();
  });
});

describe("videoEmbed", () => {
  it("reads every YouTube format", () => {
    for (const url of [
      "https://www.youtube.com/watch?v=dQw4w9WgXcQ&t=10",
      "https://youtu.be/dQw4w9WgXcQ",
      "https://youtube.com/shorts/dQw4w9WgXcQ",
      "https://m.youtube.com/watch?v=dQw4w9WgXcQ"
    ]) {
      expect(videoEmbed(url)).toMatchObject({
        provider: "youtube",
        embedUrl: "https://www.youtube-nocookie.com/embed/dQw4w9WgXcQ?rel=0",
        thumbnail: "https://i.ytimg.com/vi/dQw4w9WgXcQ/hqdefault.jpg"
      });
    }
  });

  it("reads Vimeo and ignores other sites", () => {
    expect(videoEmbed("https://vimeo.com/123456789").embedUrl).toBe("https://player.vimeo.com/video/123456789");
    expect(videoEmbed("https://www.instagram.com/reel/abc/")).toBeNull();
  });
});

describe("hasMemberAccess", () => {
  it("needs a paid consultation or package", () => {
    expect(hasMemberAccess({ appointments: [{ payment_status: "pending" }] })).toBe(false);
    expect(hasMemberAccess({ appointments: [{ payment_status: "paid" }] })).toBe(true);
    expect(hasMemberAccess({ appointments: [{ payment_status: "waived" }] })).toBe(true);
    expect(hasMemberAccess({ packages: [{ payment_status: "paid" }] })).toBe(true);
    expect(hasMemberAccess({ packages: [{ payment_status: "pending" }] })).toBe(false);
  });
});

describe("unreadPostCount", () => {
  const posts = [{ created_at: "2026-11-20T10:00:00Z" }, { created_at: "2026-11-25T10:00:00Z" }];
  it("counts posts after the last visit", () => {
    expect(unreadPostCount(posts, null)).toBe(2);
    expect(unreadPostCount(posts, "2026-11-22T00:00:00Z")).toBe(1);
    expect(unreadPostCount(posts, "2026-11-26T00:00:00Z")).toBe(0);
  });
});

describe("files", () => {
  it("builds a clean path and checks it", () => {
    const path = memberFilePath("materiais", "Guia de Lanches (versão 2).PDF", "abc");
    expect(path).toBe("materiais/abc-guia-de-lanches-versao-2-.pdf");
    expect(isMemberFilePath(path, "materiais")).toBe(true);
    expect(isMemberFilePath("materiais/../x.pdf", "materiais")).toBe(false);
    expect(isMemberFilePath(path, "mural")).toBe(false);
  });

  it("formats sizes", () => {
    expect(formatFileSize(2048)).toBe("2 KB");
    expect(formatFileSize(3.5 * 1024 * 1024)).toBe("3,5 MB");
    expect(formatFileSize(0)).toBe("");
  });
});

describe("rows", () => {
  it("requires the PDF or the link", () => {
    expect(materialRow({ kind: "pdf", title: "Guia" }).error).toBeTruthy();
    expect(materialRow({ kind: "video", title: "Receita", url: "nada" }).error).toBeTruthy();
    const { row } = materialRow({ kind: "video", title: "Receita", url: "youtu.be/dQw4w9WgXcQ" });
    expect(row).toMatchObject({ url: "https://youtu.be/dQw4w9WgXcQ", storage_path: null });
  });

  it("keeps the current PDF when editing", () => {
    const { row } = materialRow(
      { kind: "pdf", title: "Guia" },
      { keepFile: { path: "materiais/1-guia.pdf", name: "guia.pdf", size: 10 } }
    );
    expect(row).toMatchObject({ storage_path: "materiais/1-guia.pdf", file_name: "guia.pdf" });
  });

  it("validates the post link and file", () => {
    expect(postRow({ body: "Oi", linkUrl: "javascript:x" }).error).toBeTruthy();
    expect(postRow({ body: "Oi", file: { path: "materiais/x.pdf" } }).error).toBeTruthy();
    const { row } = postRow({ body: "Nova receita!", linkUrl: "youtu.be/dQw4w9WgXcQ", linkLabel: "Ver" });
    expect(row).toMatchObject({ link_url: "https://youtu.be/dQw4w9WgXcQ", link_label: "Ver", storage_path: null });
  });
});
