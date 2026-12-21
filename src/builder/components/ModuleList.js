/**
 * Left sidebar: searchable list of modules.
 */
import { __ } from '@wordpress/i18n';
import { useState } from '@wordpress/element';
import { Button, SearchControl, Spinner } from '@wordpress/components';
import { getConfig } from '../api';
import Dashicon from './Dashicon';

/**
 * Builder URL for a module.
 *
 * @param {number} id Module ID.
 * @return {string} URL.
 */
function moduleUrl( id ) {
	const url = new URL( getConfig().builderUrl, window.location.href );
	url.searchParams.set( 'module', String( id ) );
	return url.toString();
}

/**
 * @param {Object}   props
 * @param {?Array}   props.modules   Modules, or null while loading.
 * @param {number}   props.currentId Current module ID.
 * @param {Function} props.onCollapse Collapse the sidebar.
 */
export default function ModuleList( { modules, currentId, onCollapse } ) {
	const [ search, setSearch ] = useState( '' );
	const term = search.trim().toLowerCase();
	const filtered = ( modules || [] ).filter(
		( module ) => ! term || module.title.toLowerCase().includes( term ) || module.key.includes( term )
	);

	return (
		<nav className="scmb-modules" aria-label={ __( 'Modules', 'secure-custom-module-builder' ) }>
			<div className="scmb-modules__header">
				<strong>{ __( 'Modules', 'secure-custom-module-builder' ) }</strong>
				<Button size="small" onClick={ onCollapse } label={ __( 'Hide module list', 'secure-custom-module-builder' ) } showTooltip>
					<Dashicon icon="arrow-left-alt2" />
				</Button>
			</div>
			<div className="scmb-modules__search">
				<SearchControl
					__nextHasNoMarginBottom
					size="compact"
					value={ search }
					onChange={ setSearch }
					label={ __( 'Search modules', 'secure-custom-module-builder' ) }
					placeholder={ __( 'Search modules', 'secure-custom-module-builder' ) }
				/>
			</div>
			<ul className="scmb-modules__list">
				{ null === modules ? (
					<li className="scmb-modules__loading">
						<Spinner />
					</li>
				) : null }
				{ filtered.map( ( module ) => (
					<li key={ module.id }>
						<a
							href={ moduleUrl( module.id ) }
							className={ 'scmb-modules__item' + ( module.id === currentId ? ' is-current' : '' ) }
							aria-current={ module.id === currentId ? 'page' : undefined }
						>
							<Dashicon icon={ module.icon || 'admin-post' } />
							<span className="scmb-modules__title">{ module.title || __( '(no title)', 'secure-custom-module-builder' ) }</span>
							{ module.status !== 'publish' ? (
								<span className="scmb-badge">{ __( 'Draft', 'secure-custom-module-builder' ) }</span>
							) : null }
							{ ! module.active ? (
								<span className="scmb-badge scmb-badge--muted">{ __( 'Off', 'secure-custom-module-builder' ) }</span>
							) : null }
						</a>
					</li>
				) ) }
				{ modules && ! filtered.length ? (
					<li className="scmb-modules__none">{ __( 'No modules found.', 'secure-custom-module-builder' ) }</li>
				) : null }
			</ul>
			<div className="scmb-modules__footer">
				<Button variant="secondary" href={ getConfig().builderUrl } className="scmb-modules__new">
					<Dashicon icon="plus-alt2" />
					{ __( 'New module', 'secure-custom-module-builder' ) }
				</Button>
			</div>
		</nav>
	);
}
