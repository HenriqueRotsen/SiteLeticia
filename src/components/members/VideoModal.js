"use client";

import { ExternalLink } from "lucide-react";
import Modal from "@/components/ui/Modal";

// Player do YouTube/Vimeo dentro do site.
export default function VideoModal({ video, onClose }) {
  return (
    <Modal open={Boolean(video)} onClose={onClose} title={video?.title || "Vídeo"} size="xl">
      {video ? (
        <div>
          <div className="relative aspect-video w-full overflow-hidden rounded-2xl bg-graphite">
            <iframe
              src={video.embedUrl}
              title={video.title || "Vídeo"}
              className="absolute inset-0 h-full w-full"
              allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; fullscreen"
              allowFullScreen
              referrerPolicy="strict-origin-when-cross-origin"
            />
          </div>
          {video.description ? (
            <p className="mt-4 whitespace-pre-line text-sm leading-6 text-graphite/70">{video.description}</p>
          ) : null}
          {video.url ? (
            <a
              href={video.url}
              target="_blank"
              rel="noopener noreferrer"
              className="mt-3 inline-flex items-center gap-1 text-xs font-semibold text-olive-800 hover:underline"
            >
              Abrir no site do vídeo
              <ExternalLink className="h-3 w-3" />
            </a>
          ) : null}
        </div>
      ) : null}
    </Modal>
  );
}
