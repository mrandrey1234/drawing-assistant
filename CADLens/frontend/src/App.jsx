import { useState, useCallback } from 'react';
import axios from 'axios';
import { Upload, Loader2, FileText } from 'lucide-react';
import Toolbar from './components/Toolbar';
import DrawingCanvas from './components/DrawingCanvas';
import BalloonList from './components/BalloonList';
import CatalogSearch, { CatalogCard } from './components/Catalog';
import HistoryPage from './components/History';
import './App.css';

import { API } from './api';


export default function App() {
  const [view, setView] = useState('upload'); // 'upload' | 'annotate'
  const [uploading, setUploading] = useState(false);
  const [dragOver, setDragOver] = useState(false);
  const [documentId, setDocumentId] = useState(null);
  const [pageCount, setPageCount] = useState(1);
  const [pageWidth, setPageWidth] = useState(0);
  const [pageHeight, setPageHeight] = useState(0);
  const [currentPage, setCurrentPage] = useState(1);
  const [balloons, setBalloons] = useState([]);
  const [selectedBalloonId, setSelectedBalloonId] = useState(null);
  const [selectedForExport, setSelectedForExport] = useState(new Set());
  const [exporting, setExporting] = useState(false);
  const [mode, setMode] = useState('auto'); // 'auto' | 'manual'
  const [zoom, setZoom] = useState(1.0); // 1.0 = 100%, 1.5 = 150%, etc.
  const [sidebarOpen, setSidebarOpen] = useState(true);
  const [error, setError] = useState(null);
  const [recognizer, setRecognizer] = useState('paddleocr');

  const openSaved = async (id) => {
    const { data } = await axios.get(`${API}/document/${id}`);
    setDocumentId(id); setPageCount(data.page_count);
    setPageWidth(data.page_width); setPageHeight(data.page_height);
    setBalloons(data.balloons); setSelectedBalloonId(null); setSelectedForExport(new Set());
    setRecognizer('paddleocr');
    setCurrentPage(1); setZoom(0.25); setError(null); setView('annotate');
  };
  const navigation = <nav className="app-tabs" aria-label="Разделы приложения">
    <span className="app-tabs-brand">Чертёж<span>Контроль</span></span>
    <button className={view !== 'search' ? 'active' : ''} aria-current={view !== 'search' ? 'page' : undefined} onClick={() => setView(documentId ? 'annotate' : 'upload')}>Чертёж</button>
    <button className={view === 'search' ? 'active' : ''} aria-current={view === 'search' ? 'page' : undefined} onClick={() => setView('search')} disabled={uploading}>Поиск</button>
    <button className={view === 'history' ? 'active' : ''} aria-current={view === 'history' ? 'page' : undefined} onClick={() => setView('history')}>История</button>
  </nav>;

  const handleUpload = useCallback(async (file) => {
    if (!file || !file.name.toLowerCase().endsWith('.pdf')) {
      setError('Выберите файл чертежа в формате PDF.');
      return;
    }
    setError(null);
    setUploading(true);
    try {
      const form = new FormData();
      form.append('file', file);
      const { data } = await axios.post(`${API}/upload`, form, {
        params: { recognizer },
        headers: { 'Content-Type': 'multipart/form-data' },
      });
      setDocumentId(data.document_id);
      setPageCount(data.page_count);
      setPageWidth(data.page_width);
      setPageHeight(data.page_height);
      setBalloons(data.balloons);
      setRecognizer(data.recognizer || recognizer);
      const recognitionErrors = Object.entries(data.recognition_models || {}).filter(([, result]) => result.error);
      if (recognitionErrors.length) setError(`Не удалось запустить одну из моделей: ${recognitionErrors.map(([name, result]) => `${name}: ${result.error}`).join(' · ')}`);
      setSelectedForExport(new Set());
      setCurrentPage(1);
      setZoom(0.25);
      setView('annotate');
    } catch (err) {
      setError(err?.response?.data?.detail || 'Не удалось загрузить файл. Проверьте, запущена ли программа.');
    } finally {
      setUploading(false);
    }
  }, [recognizer]);

  const handleDrop = useCallback(
    (e) => {
      e.preventDefault();
      setDragOver(false);
      const file = e.dataTransfer.files[0];
      handleUpload(file);
    },
    [handleUpload]
  );

  const handleFileInput = (e) => handleUpload(e.target.files[0]);

  // Balloon state updaters passed down to children
  const addBalloon = (b) => setBalloons((prev) => [...prev, b]);
  const updateBalloon = (updated) =>
    setBalloons((prev) => prev.map((b) => (b.id === updated.id ? updated : b)));
  const removeBalloon = (id) => {
    setBalloons((prev) => prev.filter((b) => b.id !== id));
    setSelectedForExport((prev) => {
      const next = new Set(prev);
      next.delete(id);
      return next;
    });
  };

  const toggleSelectForExport = useCallback((id) => {
    setSelectedForExport((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  }, []);

  const selectAllForExport = useCallback(() => {
    // Select all balloons on the current page
    setSelectedForExport((prev) => {
      const next = new Set(prev);
      balloons.filter((b) => b.page === currentPage).forEach((b) => next.add(b.id));
      return next;
    });
  }, [balloons, currentPage]);

  const deselectAllForExport = useCallback(() => {
    setSelectedForExport(new Set());
  }, []);

  // Shared Excel Export Handler (All vs Selected)
  const handleExport = useCallback(async (isManualSelected = false) => {
    if (!documentId || exporting) return;
    const ids = isManualSelected ? Array.from(selectedForExport) : [];
    if (isManualSelected && ids.length === 0) {
      alert('Отметьте хотя бы одну запись в списке справа.');
      return;
    }

    setExporting(true);
    try {
      let response;
      if (isManualSelected) {
        response = await axios.post(`${API}/export/${documentId}/selected`, {
          balloon_ids: ids,
        }, {
          responseType: 'blob',
        });
      } else {
        response = await axios.get(`${API}/export/${documentId}`, {
          responseType: 'blob',
        });
      }

      const filename = isManualSelected
        ? `razmery_${documentId}_selected.xlsx`
        : `razmery_${documentId}.xlsx`;

      const blob = new Blob([response.data], {
        type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
      });
      const url = window.URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.style.display = 'none';
      a.href = url;
      a.download = filename;
      document.body.appendChild(a);
      a.click();
      setTimeout(() => {
        document.body.removeChild(a);
        window.URL.revokeObjectURL(url);
      }, 1500);
    } catch (err) {
      console.warn('Axios blob export failed, falling back to direct navigation...', err);
      if (isManualSelected) {
        window.location.href = `${API}/export/${documentId}?balloon_ids=${ids.join(',')}`;
      } else {
        window.location.href = `${API}/export/${documentId}`;
      }
    } finally {
      setExporting(false);
    }
  }, [documentId, exporting, selectedForExport]);

  if (view === 'search') return <>{navigation}<CatalogSearch onOpen={openSaved}/></>;
  if (view === 'history') return <>{navigation}<HistoryPage onOpen={openSaved}/></>;
  if (view === 'upload') {
    return (
      <>{navigation}<div className="upload-screen">
        <div className="upload-hero">
          <div className="logo-mark">
            <span>Чертёж</span><span className="logo-accent">Контроль</span>
          </div>
          <p className="upload-subtitle">
            Размеры на чертеже — от распознавания до таблицы контроля.
          </p>
        </div>

      <div className="recognizer-choice glass-panel">
          <label>Модель распознавания</label>
          <strong>PaddleOCR · PP-OCRv5</strong>
          <span>Локально распознаёт размеры и записывает их в метки. Тяжёлая нейросеть не запускается в фоне.</span>
        </div>

        <div
          className={`drop-zone glass-panel ${dragOver ? 'drop-zone--active' : ''} ${uploading ? 'drop-zone--loading' : ''}`}
          onDragOver={(e) => { e.preventDefault(); setDragOver(true); }}
          onDragLeave={() => setDragOver(false)}
          onDrop={handleDrop}
          onClick={() => !uploading && document.getElementById('pdf-input').click()}
        >
          <input id="pdf-input" type="file" accept=".pdf" onChange={handleFileInput} />
          {uploading ? (
            <div className="upload-loading">
              <Loader2 size={48} className="spin" />
              <p>PaddleOCR распознаёт чертёж…</p>
              <span className="upload-hint">Обработка выполняется локально; время зависит от числа листов и качества скана</span>
            </div>
          ) : (
            <div className="upload-idle">
              <div className="upload-icon-wrap">
                <Upload size={40} />
              </div>
              <p className="upload-cta">Перетащите чертёж сюда</p>
              <span className="upload-hint">или нажмите, чтобы выбрать PDF</span>
            </div>
          )}
        </div>

        {error && <div className="error-banner">{error}</div>}

        <div className="feature-grid">
          {[
            { icon: '🔍', title: 'Распознавание', desc: 'Загрузите PDF и получите найденные обозначения' },
            { icon: '⚙️', title: 'Проверка размеров', desc: 'Сверяйте метки с чертежом и исправляйте значения' },
            { icon: '📊', title: 'Таблица контроля', desc: 'Сохраните все записи или выбранные строки в Excel' },
          ].map((f) => (
            <div key={f.title} className="feature-card glass-panel">
              <span className="feature-icon">{f.icon}</span>
              <h3>{f.title}</h3>
              <p>{f.desc}</p>
            </div>
          ))}
        </div>
      </div></>
    );
  }

  // ── Annotate view ────────────────────────────────────────────────────────
  const pageBalloons = balloons.filter((b) => b.page === currentPage);

  return (
    <>{navigation}<div className="annotate-screen">
      <Toolbar
        documentId={documentId}
        mode={mode}
        setMode={setMode}
        zoom={zoom}
        setZoom={setZoom}
        onNewUpload={() => {
          setView('upload');
          setDocumentId(null);
          setBalloons([]);
          setSelectedForExport(new Set());
        }}
        onExportAll={() => handleExport(false)}
        onExportSelected={() => handleExport(true)}
        selectedCount={selectedForExport.size}
        totalCount={balloons.length}
        exporting={exporting}
        sidebarOpen={sidebarOpen}
        onToggleSidebar={() => setSidebarOpen((prev) => !prev)}
      />
      <CatalogCard key={documentId} documentId={documentId} balloons={balloons} recognizer={recognizer}/>
      {error && <div role="alert" className="error-banner">{error}</div>}
      <div className={`annotate-body ${!sidebarOpen ? 'sidebar-collapsed' : ''}`}>
        <div className="canvas-area">
          <DrawingCanvas
            documentId={documentId}
            currentPage={currentPage}
            pageCount={pageCount}
            pageWidth={pageWidth}
            pageHeight={pageHeight}
            balloons={pageBalloons}
            selectedBalloonId={selectedBalloonId}
            setSelectedBalloonId={setSelectedBalloonId}
            selectedForExport={selectedForExport}
            toggleSelectForExport={toggleSelectForExport}
            mode={mode}
            zoom={zoom}
            onBalloonAdded={addBalloon}
            onBalloonMoved={updateBalloon}
            onBalloonClick={(id) => setSelectedBalloonId(id)}
          />
          {pageCount > 1 && (
            <div className="page-nav">
              <button
                className="btn-secondary page-btn"
                disabled={currentPage <= 1}
                onClick={() => setCurrentPage((p) => p - 1)}
              >
                ← Назад
              </button>
              <span className="page-indicator">
                Лист {currentPage} из {pageCount}
              </span>
              <button
                className="btn-secondary page-btn"
                disabled={currentPage >= pageCount}
                onClick={() => setCurrentPage((p) => p + 1)}
              >
                Далее →
              </button>
            </div>
          )}
        </div>
        {sidebarOpen && (
          <BalloonList
            balloons={pageBalloons}
            selectedBalloonId={selectedBalloonId}
            setSelectedBalloonId={setSelectedBalloonId}
            selectedForExport={selectedForExport}
            toggleSelectForExport={toggleSelectForExport}
            selectAllForExport={selectAllForExport}
            deselectAllForExport={deselectAllForExport}
            onExportSelected={() => handleExport(true)}
            onUpdate={updateBalloon}
            onDelete={removeBalloon}
            onClose={() => setSidebarOpen(false)}
          />
        )}
      </div>
    </div></>
  );
}
