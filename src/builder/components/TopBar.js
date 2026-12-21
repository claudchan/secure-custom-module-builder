/**
 * Top bar: back link, module name, active toggle, undo/redo, preview, save.
 */
import { __ } from '@wordpress/i18n';
import { Button, FormToggle, Spinner } from '@wordpress/components';
import { getConfig } from '../api';
import { isOn } from '../lib/model';
import Dashicon from './Dashicon';

/**
 * @param {Object}   props
 * @param {Object}   props.doc            Document.
 * @param {Function} props.onTitleChange  ( title ) => void.
 * @param {Function} props.onActiveChange ( active ) => void.
 * @param {boolean}  props.canUndo        Undo available.
 * @param {boolean}  props.canRedo        Redo available.
 * @param {Function} props.onUndo         Undo.
 * @param {Function} props.onRedo         Redo.
 * @param {boolean}  props.previewOpen    Preview visible.
 * @param {Function} props.onTogglePreview Toggle preview.
 * @param {boolean}  props.isDirty        Unsaved changes.
 * @param {boolean}  props.isSaving       Save in progress.
 * @param {Function} props.onSave         ( status? ) => void.
 */
export default function TopBar( {
	doc,
	onTitleChange,
	onActiveChange,
	canUndo,
	canRedo,
	onUndo,
	onRedo,
	previewOpen,
	onTogglePreview,
	isDirty,
	isSaving,
	onSave,
} ) {
	const isPublished = doc.status === 'publish';
	const active = isOn( doc.config.module_status );

	return (
		<header className="scmb-topbar">
			<a className="scmb-topbar__back" href={ getConfig().listUrl }>
				<Dashicon icon="arrow-left-alt" />
				<span>{ __( 'Modules', 'secure-custom-module-builder' ) }</span>
			</a>

			<div className="scmb-topbar__title">
				<Dashicon icon={ doc.config.module_icon || 'admin-post' } />
				<input
					type="text"
					className="scmb-topbar__title-input"
					value={ doc.title }
					placeholder={ __( 'Module name', 'secure-custom-module-builder' ) }
					aria-label={ __( 'Module name', 'secure-custom-module-builder' ) }
					onChange={ ( event ) => onTitleChange( event.target.value ) }
				/>
				{ ! isPublished ? <span className="scmb-badge">{ __( 'Draft', 'secure-custom-module-builder' ) }</span> : null }
			</div>

			<label className="scmb-topbar__active" htmlFor="scmb-active-toggle">
				<FormToggle id="scmb-active-toggle" checked={ active } onChange={ () => onActiveChange( ! active ) } />
				<span>{ active ? __( 'Active', 'secure-custom-module-builder' ) : __( 'Inactive', 'secure-custom-module-builder' ) }</span>
			</label>

			<div className="scmb-topbar__history">
				<Button size="compact" onClick={ onUndo } disabled={ ! canUndo } accessibleWhenDisabled label={ __( 'Undo field and settings changes', 'secure-custom-module-builder' ) } showTooltip>
					<Dashicon icon="undo" />
				</Button>
				<Button size="compact" onClick={ onRedo } disabled={ ! canRedo } accessibleWhenDisabled label={ __( 'Redo', 'secure-custom-module-builder' ) } showTooltip>
					<Dashicon icon="redo" />
				</Button>
			</div>

			<div className="scmb-topbar__actions">
				<span className="scmb-topbar__status" aria-live="polite">
					{ isSaving ? <Spinner /> : null }
					{ ! isSaving && isDirty ? __( 'Unsaved changes', 'secure-custom-module-builder' ) : null }
				</span>
				<Button variant="secondary" isPressed={ previewOpen } onClick={ onTogglePreview }>
					<Dashicon icon="visibility" />
					{ __( 'Preview', 'secure-custom-module-builder' ) }
				</Button>
				{ isPublished ? (
					<Button variant="primary" onClick={ () => onSave() } isBusy={ isSaving } disabled={ isSaving } accessibleWhenDisabled>
						{ __( 'Save', 'secure-custom-module-builder' ) }
					</Button>
				) : (
					<>
						<Button variant="tertiary" onClick={ () => onSave() } disabled={ isSaving } accessibleWhenDisabled>
							{ __( 'Save draft', 'secure-custom-module-builder' ) }
						</Button>
						<Button variant="primary" onClick={ () => onSave( 'publish' ) } isBusy={ isSaving } disabled={ isSaving } accessibleWhenDisabled>
							{ __( 'Publish', 'secure-custom-module-builder' ) }
						</Button>
					</>
				) }
			</div>
		</header>
	);
}
