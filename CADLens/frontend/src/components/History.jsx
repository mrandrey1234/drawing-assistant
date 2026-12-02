import { useEffect, useState } from 'react';
import axios from 'axios';
import { API } from '../api';

const percent = value => value == null ? '—' : `${value}%`;

export default function HistoryPage({ onOpen }) {
  const [items, setItems] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [opening, setOpening] = useState(null);
  const [addingDemo, setAddingDemo] = useState(false);
  useEffect(() => {
    let active = true;
    axios.get(`${API}/history`).then(({data}) => { if (active) setItems(data.items || []); })
      .catch(() => { if (active) setError('Не удалось загрузить историю сравнений.'); })
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, []);
  const open = async id => {
    setOpening(id);
    try { await onOpen(id); }
    catch { setError('Не удалось открыть этот чертёж.'); }
    finally { setOpening(null); }
  };
  const addDemo = async () => {
    setAddingDemo(true);
    try {
      await axios.post(`${API}/history/demo`);
      const {data} = await axios.get(`${API}/history`);
      setItems(data.items || []);
      setError('');
    } catch {
      setError('Не удалось добавить демонстрационный пример.');
    } finally {
      setAddingDemo(false);
    }
  };
  return <main className="catalog-page history-page">
    <div className="catalog-heading"><div><h1>История сравнений</h1><p>Сопоставление распознанных размеров с проверенным эталоном.</p></div><div><button className="btn-secondary" onClick={addDemo} disabled={addingDemo}>{addingDemo ? 'Добавляем…' : 'Добавить демо-пример'}</button> <span className="catalog-total">Запусков: {items.length}</span></div></div>
    <p className="history-hint">Итоговая оценка F1 учитывает и лишние значения, и пропущенные эталонные размеры. Отдельная доля верных среди найденных может быть 100%, даже если модель пропустила часть размеров. Для расчёта нужен эталон, проверенный вручную.</p>
    {error && <p role="alert" className="catalog-error">{error}</p>}
    {loading && <p>Загружаем историю…</p>}
    {!loading && !items.length && <div className="catalog-empty"><h2>Сравнений пока нет</h2><p>Откройте чертёж, сохраните проверенные размеры в карточке и нажмите «Сравнить модели».</p></div>}
    {!!items.length && <div className="history-table-wrap glass-panel"><table className="history-table">
      <thead><tr><th>Дата</th><th>Чертёж / модель</th><th>Найденные размеры, мм</th><th>Совпало / эталон</th><th>Итоговая оценка (F1)</th><th>Верно среди найденных</th><th>Полнота</th><th>Сек.</th><th>Результат</th></tr></thead>
      <tbody>{items.flatMap(run => run.models.map((model, index) => <tr key={`${run.id}-${model.name}`}>
        {index === 0 && <td rowSpan={run.models.length}>{new Date(run.created_at).toLocaleString('ru-RU')}</td>}
        {index === 0 && <td rowSpan={run.models.length} className="history-drawing"><strong>{run.is_demo && <span className="history-demo-badge"></span>}{run.filename}</strong><div>{run.reference_verified ? 'Эталон: ' + run.reference.join(' · ') + ' мм' : 'Эталон не подтверждён'}</div>{!run.is_demo && <button className="btn-secondary" onClick={() => open(run.document_id)} disabled={opening !== null}>{opening === run.document_id ? 'Открываем…' : 'Открыть чертёж'}</button>}</td>}
        <td><strong>{model.name}</strong><div className="history-values">{model.dimensions.length ? model.dimensions.join(' · ') : 'Размеры не найдены'}</div></td>
        <td>{model.metrics ? `${model.metrics.correct} / ${model.metrics.expected}` : '—'}</td>
        <td className="history-f1">{percent(model.metrics?.f1)}</td><td>{percent(model.metrics?.precision)}</td><td>{percent(model.metrics?.recall)}</td>
        <td>{model.seconds == null ? '—' : model.seconds}</td>
        <td>{run.is_demo ? <span className="history-demo-badge">Симуляция · не запускалась</span> : model.error ? <span className="history-error" title={model.error}>Ошибка распознавания</span> : run.best_model === model.name ? <span className="history-best">Лучший F1</span> : model.metrics ? 'Сравнено' : run.reference_verified ? 'Нет результата' : 'Нужен эталон'}</td>
      </tr>))}</tbody>
    </table></div>}
  </main>;
}
