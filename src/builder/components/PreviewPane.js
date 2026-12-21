/**
 * Live preview: posts the unsaved module to the front end and shows the
 * result in an iframe so the theme's styles apply.
 */
import { __ } from '@wordpress/i18n';
import { useEffect, useRef, useState } from '@wordpress/element';
import { Button } from '@wordpress/components';
import { getConfig } from '../api';
import Dashicon from './Dashicon';

const DEVICES = [
	{ key: 'desktop', label: __( 'Desktop', 'secure-custom-module-builder' ), icon: 'desktop', width: '100%' },
	{ key: 'tablet', label: __( 'Tablet', 'secure-custom-module-builder' ), icon: 'tablet', width: '768px' },
	{ key: 'mobile', label: __( 'Mobile', 'secure-custom-module-builder' ), icon: 'smartphone', width: '390px' },
];

const FRAME_NAME = 'scmb-builder-preview-frame';

/**
 * @param {Object} props
 * @param {Object} props.payload { html, css, js, compact, fields } preview data.
 */
export default function PreviewPane( { payload } ) {
	const config = getConfig();
	const formRef = useRef( null );
	const [ device, setDevice ] = useState( 'desktop' );
	const [ loading, setLoading ] = useState( true );
	const serialized = JSON.stringify( payload );

	const refresh = () => {
		if ( formRef.current ) {
			setLoading( true );
			formRef.current.submit();
		}
	};

	useEffect( () => {
		const timer = window.setTimeout( refresh, 600 );
		return () => window.clearTimeout( timer );
	}, [ serialized ] );

	const current = DEVICES.find( ( item ) => item.key === device );

	return (
		<div className="scmb-preview">
			<div className="scmb-preview__toolbar">
				<strong>{ __( 'Live preview', 'secure-custom-module-builder' ) }</strong>
				<span className="scmb-preview__hint">
					{ __( 'Uses sample values and field defaults.', 'secure-custom-module-builder' ) }
				</span>
				<div className="scmb-preview__devices" role="group" aria-label={ __( 'Preview width', 'secure-custom-module-builder' ) }>
					{ DEVICES.map( ( item ) => (
						<Button
							key={ item.key }
							size="small"
							isPressed={ device === item.key }
							onClick={ () => setDevice( item.key ) }
							label={ item.label }
							showTooltip
						>
							<Dashicon icon={ item.icon } />
						</Button>
					) ) }
				</div>
				<Button size="small" onClick={ refresh } label={ __( 'Reload preview', 'secure-custom-module-builder' ) } showTooltip>
					<Dashicon icon="update" className={ loading ? 'scmb-spin' : '' } />
				</Button>
			</div>
			{ ! config.canRunScripts && payload.js ? (
				<p className="scmb-preview__note">
					{ __( 'Module JavaScript only runs in the preview for administrators.', 'secure-custom-module-builder' ) }
				</p>
			) : null }
			<div className="scmb-preview__stage">
				<iframe
					name={ FRAME_NAME }
					title={ __( 'Module preview', 'secure-custom-module-builder' ) }
					className="scmb-preview__frame"
					style={ { width: current.width } }
					onLoad={ () => setLoading( false ) }
				/>
			</div>
			<form ref={ formRef } method="post" action={ config.previewUrl } target={ FRAME_NAME } hidden>
				<input type="hidden" name="scmb_builder_preview" value="1" />
				<input type="hidden" name="_scmb_nonce" value={ config.previewNonce } />
				<input type="hidden" name="payload" value={ serialized } />
			</form>
		</div>
	);
}
