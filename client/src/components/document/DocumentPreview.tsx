import { useEffect, useRef, useState } from 'react';
import * as pdfjsLib from 'pdfjs-dist';
import {
  ChevronLeft,
  ChevronRight,
  Maximize2,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';
import { Button } from '@/components/ui/button';

pdfjsLib.GlobalWorkerOptions.workerSrc = new URL(
  'pdfjs-dist/build/pdf.worker.min.mjs',
  import.meta.url
).toString();

interface DocumentPreviewProps {
  previewUrl: string;
  mimeType: string;
  filename: string;
  activePage?: number;
  onPageChange?: (page: number) => void;
}

export function DocumentPreview({
  previewUrl,
  mimeType,
  filename,
  activePage,
  onPageChange,
}: DocumentPreviewProps) {
  const isPdf = mimeType === 'application/pdf';
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const containerRef = useRef<HTMLDivElement | null>(null);

  const [pdfDoc, setPdfDoc] = useState<pdfjsLib.PDFDocumentProxy | null>(null);
  const [numPages, setNumPages] = useState(1);
  const [currentPage, setCurrentPage] = useState(1);
  const [scale, setScale] = useState(1.1);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  // Sync external activePage prop (e.g. from Guided Assistant)
  useEffect(() => {
    if (activePage && activePage >= 1 && activePage <= numPages && activePage !== currentPage) {
      setCurrentPage(activePage);
    }
  }, [activePage, numPages, currentPage]);

  // Load PDF document
  useEffect(() => {
    if (!isPdf || !previewUrl) {
      setLoading(false);
      return;
    }

    let cancelled = false;
    setLoading(true);
    setError(null);

    const loadingTask = pdfjsLib.getDocument(previewUrl);
    loadingTask.promise
      .then((doc) => {
        if (cancelled) return;
        setPdfDoc(doc);
        setNumPages(doc.numPages);
        setLoading(false);
      })
      .catch(() => {
        if (cancelled) return;
        setError('Unable to load PDF preview. You can still proceed with analysis.');
        setLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, [isPdf, previewUrl]);

  // Render current visible page to canvas
  useEffect(() => {
    if (!isPdf || !pdfDoc || !canvasRef.current) return;

    let renderTask: pdfjsLib.RenderTask | null = null;
    let cancelled = false;

    pdfDoc.getPage(currentPage).then((page) => {
      if (cancelled || !canvasRef.current) return;
      const viewport = page.getViewport({ scale });
      const canvas = canvasRef.current;
      const context = canvas.getContext('2d');
      if (!context) return;

      canvas.height = viewport.height;
      canvas.width = viewport.width;

      renderTask = page.render({
        canvas,
        canvasContext: context,
        viewport,
      });
      renderTask.promise.catch(() => {
        // Ignore cancelled render tasks
      });
    });

    return () => {
      cancelled = true;
      renderTask?.cancel();
    };
  }, [isPdf, pdfDoc, currentPage, scale]);

  const goToPage = (nextPage: number) => {
    const clamped = Math.min(numPages, Math.max(1, nextPage));
    setCurrentPage(clamped);
    onPageChange?.(clamped);
  };

  const fitToWidth = async () => {
    if (!pdfDoc || !containerRef.current) return;
    const page = await pdfDoc.getPage(currentPage);
    const unscaledViewport = page.getViewport({ scale: 1 });
    const containerWidth = containerRef.current.clientWidth - 32;
    if (containerWidth > 0) {
      setScale(Math.max(0.5, Math.min(2.5, containerWidth / unscaledViewport.width)));
    }
  };

  return (
    <div className="flex flex-col rounded-xl border border-[#E2E8F0] bg-white overflow-hidden h-full">
      {/* Toolbar */}
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#E2E8F0] bg-[#F8FAFC] px-3 py-2">
        <span className="text-xs font-medium text-[#475569] truncate max-w-[200px]">
          {filename}
        </span>

        {isPdf && (
          <div className="flex items-center gap-1.5">
            <Button
              type="button"
              variant="ghost"
              size="icon"
              onClick={() => goToPage(currentPage - 1)}
              disabled={currentPage <= 1}
              aria-label="Previous page"
            >
              <ChevronLeft className="h-4 w-4" />
            </Button>
            <span className="text-xs font-medium text-[#111827] min-w-[70px] text-center">
              Page {currentPage} / {numPages}
            </span>
            <Button
              type="button"
              variant="ghost"
              size="icon"
              onClick={() => goToPage(currentPage + 1)}
              disabled={currentPage >= numPages}
              aria-label="Next page"
            >
              <ChevronRight className="h-4 w-4" />
            </Button>

            <div className="h-4 w-px bg-[#E2E8F0] mx-1" />

            <Button
              type="button"
              variant="ghost"
              size="icon"
              onClick={() => setScale((s) => Math.max(0.5, Number((s - 0.2).toFixed(2))))}
              aria-label="Zoom out"
            >
              <ZoomOut className="h-4 w-4" />
            </Button>
            <span className="text-xs text-[#64748B] min-w-[40px] text-center">
              {Math.round(scale * 100)}%
            </span>
            <Button
              type="button"
              variant="ghost"
              size="icon"
              onClick={() => setScale((s) => Math.min(2.5, Number((s + 0.2).toFixed(2))))}
              aria-label="Zoom in"
            >
              <ZoomIn className="h-4 w-4" />
            </Button>
            <Button
              type="button"
              variant="ghost"
              size="icon"
              onClick={fitToWidth}
              aria-label="Fit to width"
              title="Fit to width"
            >
              <Maximize2 className="h-4 w-4" />
            </Button>
          </div>
        )}
      </div>

      {/* Viewer Body */}
      <div
        ref={containerRef}
        className="flex-1 overflow-auto bg-[#F1F5F9] p-4 flex items-start justify-center min-h-[340px] max-h-[600px]"
      >
        {loading && (
          <div className="flex flex-col items-center justify-center py-16 gap-2">
            <div className="h-7 w-7 animate-spin rounded-full border-2 border-[#2563EB] border-t-transparent" />
            <p className="text-xs text-[#64748B]">Loading document preview...</p>
          </div>
        )}

        {error && (
          <div className="rounded-lg border border-[#E2E8F0] bg-white p-4 text-sm text-[#64748B]">
            {error}
          </div>
        )}

        {!loading && !error && isPdf && (
          <canvas
            ref={canvasRef}
            className="shadow-sm border border-[#E2E8F0] bg-white max-w-full h-auto"
          />
        )}

        {!loading && !error && !isPdf && (
          <img
            src={previewUrl}
            alt={filename}
            className="max-w-full h-auto rounded-lg shadow-sm border border-[#E2E8F0] bg-white"
          />
        )}
      </div>
    </div>
  );
}
