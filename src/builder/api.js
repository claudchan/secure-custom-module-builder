/**
 * REST client for the builder.
 */
import apiFetch from '@wordpress/api-fetch';

const config = window.scmbBuilderConfig || {};
const base = config.restPath || '/scmb/v1';

export function fetchModules() {
	return apiFetch( { path: `${ base }/modules` } );
}

export function fetchModule( id ) {
	return apiFetch( { path: `${ base }/modules/${ id }` } );
}

export function saveModule( id, payload ) {
	return apiFetch( {
		path: id ? `${ base }/modules/${ id }` : `${ base }/modules`,
		method: 'POST',
		data: payload,
	} );
}

export function getConfig() {
	return config;
}
