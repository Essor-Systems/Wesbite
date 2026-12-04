import { render } from '@solidjs/web';
import '@fontsource-variable/geist';
import '@fontsource-variable/geist-mono';
import './index.css';
import { App } from './ui/App';

const solidContainer = document.getElementById('solid-root');
if (solidContainer) {
  render(() => <App />, solidContainer);
}
