import React from 'react';
import ReactDOM from 'react-dom/client';
import { ClipperWorkspace } from '../components/ClipperWorkspace';
import '../styles.css';

ReactDOM.createRoot(document.getElementById('root')!).render(
  <React.StrictMode>
    <ClipperWorkspace mode="sidepanel" />
  </React.StrictMode>
);
