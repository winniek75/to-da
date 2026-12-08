import './style.css';
import { start } from './ui.js';

// 開発サーバーで ?mock=1 を付けたときだけ、仮のデータベースで動かす（動作確認用）
const useMock = import.meta.env.DEV && new URLSearchParams(location.search).has('mock');
(useMock ? import('./db.mock.js') : import('./db.js')).then(start);
