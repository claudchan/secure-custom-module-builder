/**
 * SCMB module builder entry point.
 */
import { createRoot } from '@wordpress/element';
import App from './components/App';
import './style.scss';

function mount() {
	const container = document.getElementById( 'scmb-builder-root' );

	if ( container ) {
		createRoot( container ).render( <App /> );
	}
}

if ( document.readyState === 'loading' ) {
	document.addEventListener( 'DOMContentLoaded', mount );
} else {
	mount();
}
