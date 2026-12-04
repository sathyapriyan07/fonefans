import React from 'react';import {createRoot} from 'react-dom/client';import {BrowserRouter} from 'react-router-dom';import App from './App.jsx';import './styles.css';import './entity-cards.css';import './theme.css';import './broadcastStandings.css';import './design-system.css';
createRoot(document.getElementById('root')).render(<BrowserRouter><App/></BrowserRouter>);
