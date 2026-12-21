/**
 * Module settings: label, key, category, icon, description, thumbnail, toggles.
 */
import { __, sprintf } from '@wordpress/i18n';
import { useState } from '@wordpress/element';
import {
	Button,
	Dropdown,
	Notice,
	SearchControl,
	SelectControl,
	TextControl,
	TextareaControl,
	ToggleControl,
} from '@wordpress/components';
import { DASHICONS } from '../lib/catalog';
import { isOn } from '../lib/model';
import { normalizeModuleKey, normalizeModuleKeyWhileTyping } from '../lib/names';
import { getConfig } from '../api';
import Dashicon from './Dashicon';

/**
 * Dashicon picker.
 *
 * @param {Object}   props
 * @param {string}   props.value    Icon name.
 * @param {Function} props.onChange ( icon ) => void.
 */
function IconPicker( { value, onChange } ) {
	const [ search, setSearch ] = useState( '' );
	const icons = DASHICONS.filter( ( icon ) => icon.includes( search.trim().toLowerCase() ) );

	return (
		<div className="scmb-field-group">
			<span className="scmb-field-group__label">{ __( 'Block icon', 'secure-custom-module-builder' ) }</span>
			<Dropdown
				popoverProps={ { placement: 'bottom-start' } }
				renderToggle={ ( { isOpen, onToggle } ) => (
					<Button variant="secondary" onClick={ onToggle } aria-expanded={ isOpen } className="scmb-icon-toggle">
						<Dashicon icon={ value || 'admin-post' } />
						<span>{ value || 'admin-post' }</span>
					</Button>
				) }
				renderContent={ ( { onClose } ) => (
					<div className="scmb-icon-picker">
						<SearchControl
							__nextHasNoMarginBottom
							value={ search }
							onChange={ setSearch }
							label={ __( 'Search icons', 'secure-custom-module-builder' ) }
						/>
						<div className="scmb-icon-picker__grid" role="listbox" aria-label={ __( 'Icons', 'secure-custom-module-builder' ) }>
							{ icons.map( ( icon ) => (
								<Button
									key={ icon }
									className="scmb-icon-picker__item"
									isPressed={ icon === value }
									label={ icon }
									showTooltip
									onClick={ () => {
										onChange( icon );
										onClose();
									} }
								>
									<Dashicon icon={ icon } />
								</Button>
							) ) }
						</div>
						{ ! icons.length ? <p className="scmb-help">{ __( 'No icons match.', 'secure-custom-module-builder' ) }</p> : null }
					</div>
				) }
			/>
		</div>
	);
}

/**
 * Preview thumbnail picker using the WordPress media library.
 *
 * @param {Object}   props
 * @param {string}   props.value    Attachment ID (as stored).
 * @param {string}   props.url      Thumbnail URL.
 * @param {Function} props.onChange ( id, url ) => void.
 */
function ThumbnailPicker( { value, url, onChange } ) {
	const hasImage = parseInt( value, 10 ) > 0;

	const open = () => {
		if ( ! window.wp || ! window.wp.media ) {
			return;
		}

		const frame = window.wp.media( {
			title: __( 'Choose a preview thumbnail', 'secure-custom-module-builder' ),
			library: { type: 'image' },
			multiple: false,
			button: { text: __( 'Use this image', 'secure-custom-module-builder' ) },
		} );

		frame.on( 'select', () => {
			const attachment = frame.state().get( 'selection' ).first().toJSON();
			const sizes = attachment.sizes || {};
			onChange( String( attachment.id ), ( sizes.medium || sizes.full || attachment ).url );
		} );

		frame.open();
	};

	return (
		<div className="scmb-field-group">
			<span className="scmb-field-group__label">{ __( 'Inserter preview thumbnail', 'secure-custom-module-builder' ) }</span>
			{ hasImage && url ? <img className="scmb-thumbnail" src={ url } alt="" /> : null }
			<div className="scmb-inspector__buttons">
				<Button variant="secondary" size="small" onClick={ open }>
					{ hasImage ? __( 'Replace', 'secure-custom-module-builder' ) : __( 'Choose image', 'secure-custom-module-builder' ) }
				</Button>
				{ hasImage ? (
					<Button variant="tertiary" size="small" isDestructive onClick={ () => onChange( '0', '' ) }>
						{ __( 'Remove', 'secure-custom-module-builder' ) }
					</Button>
				) : null }
			</div>
			<p className="scmb-help">
				{ __( 'Without a thumbnail, the inserter shows a live preview with sample values.', 'secure-custom-module-builder' ) }
			</p>
		</div>
	);
}

/**
 * @param {Object}   props
 * @param {Object}   props.config          Module config values (raw strings).
 * @param {Function} props.onConfigChange  ( changes, key? ) => void.
 * @param {string}   props.thumbnailUrl    Current thumbnail URL.
 * @param {Function} props.onThumbnailUrl  ( url ) => void.
 * @param {?string}  props.savedKey        Module key as saved (null for new modules).
 * @param {?string}  props.classicUrl      Classic editor URL.
 */
export default function SettingsPanel( { config, onConfigChange, thumbnailUrl, onThumbnailUrl, savedKey, classicUrl } ) {
	const builderConfig = getConfig();
	const categories = Object.entries( builderConfig.categories || {} ).map( ( [ value, label ] ) => ( { value, label } ) );
	const keyChanged = savedKey && config.module_key && config.module_key !== savedKey;

	if ( config.module_category && ! categories.some( ( option ) => option.value === config.module_category ) ) {
		categories.push( { value: config.module_category, label: config.module_category } );
	}

	return (
		<div className="scmb-settings">
			<TextControl
				__next40pxDefaultSize
				__nextHasNoMarginBottom
				label={ __( 'Block name', 'secure-custom-module-builder' ) }
				help={ __( 'Shown in the block inserter.', 'secure-custom-module-builder' ) }
				value={ config.module_label }
				onChange={ ( value ) => onConfigChange( { module_label: value }, 'label' ) }
			/>

			<TextControl
				__next40pxDefaultSize
				__nextHasNoMarginBottom
				className="scmb-input--code"
				label={ __( 'Module key', 'secure-custom-module-builder' ) }
				help={ __( 'Stable ID used for the block and for import/export. Lowercase letters, numbers, and hyphens. Leave empty to generate one.', 'secure-custom-module-builder' ) }
				value={ config.module_key }
				onChange={ ( value ) => onConfigChange( { module_key: normalizeModuleKeyWhileTyping( value ) }, 'key' ) }
				onBlur={ () => {
					const normalized = normalizeModuleKey( config.module_key );

					if ( normalized !== config.module_key && config.module_key !== savedKey ) {
						onConfigChange( { module_key: normalized } );
					}
				} }
			/>

			{ keyChanged ? (
				<Notice status="warning" isDismissible={ false }>
					{ sprintf(
						/* translators: %s: previous module key. */
						__( 'Changing the key from "%s" creates a different block. Blocks already placed on pages use the old key and will stop rendering.', 'secure-custom-module-builder' ),
						savedKey
					) }{ ' ' }
					<Button variant="link" onClick={ () => onConfigChange( { module_key: savedKey } ) }>
						{ __( 'Restore key', 'secure-custom-module-builder' ) }
					</Button>
				</Notice>
			) : null }

			<SelectControl
				__next40pxDefaultSize
				__nextHasNoMarginBottom
				label={ __( 'Inserter category', 'secure-custom-module-builder' ) }
				value={ config.module_category }
				options={ categories }
				onChange={ ( value ) => onConfigChange( { module_category: value } ) }
			/>

			<IconPicker value={ config.module_icon } onChange={ ( icon ) => onConfigChange( { module_icon: icon } ) } />

			<TextareaControl
				__nextHasNoMarginBottom
				label={ __( 'Description', 'secure-custom-module-builder' ) }
				rows={ 3 }
				value={ config.module_description }
				onChange={ ( value ) => onConfigChange( { module_description: value }, 'description' ) }
			/>

			<ThumbnailPicker
				value={ config.module_preview_image }
				url={ thumbnailUrl }
				onChange={ ( id, url ) => {
					onConfigChange( { module_preview_image: id } );
					onThumbnailUrl( url );
				} }
			/>

			<ToggleControl
				__nextHasNoMarginBottom
				label={ __( 'Active (available in the block editor)', 'secure-custom-module-builder' ) }
				checked={ isOn( config.module_status ) }
				onChange={ ( checked ) => onConfigChange( { module_status: checked ? '1' : '0' } ) }
			/>
			<ToggleControl
				__nextHasNoMarginBottom
				label={ __( 'Allow only one per page', 'secure-custom-module-builder' ) }
				checked={ isOn( config.module_single_instance ) }
				onChange={ ( checked ) => onConfigChange( { module_single_instance: checked ? '1' : '0' } ) }
			/>
			<ToggleControl
				__nextHasNoMarginBottom
				label={ __( 'Minify CSS and JavaScript', 'secure-custom-module-builder' ) }
				checked={ isOn( config.module_compact_code ) }
				onChange={ ( checked ) => onConfigChange( { module_compact_code: checked ? '1' : '0' } ) }
			/>

			{ classicUrl ? (
				<p className="scmb-help">
					<a href={ classicUrl }>{ __( 'Open this module in the classic editor', 'secure-custom-module-builder' ) }</a>
				</p>
			) : null }
		</div>
	);
}
