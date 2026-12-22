/**
 * Settings for the selected field.
 */
import { __, sprintf } from '@wordpress/i18n';
import { useEffect, useMemo, useRef, useState } from '@wordpress/element';
import { Button, Notice, SelectControl, TextControl, ToggleControl } from '@wordpress/components';
import { FIELD_TYPE_GROUPS, getTypeInfo } from '../lib/catalog';
import { cloneNodeAsNew, templateName } from '../lib/model';
import { normalizeFieldName, normalizeFieldNameWhileTyping } from '../lib/names';
import { buildSnippet, fieldTags } from '../lib/snippets';
import { findNode, flattenTree, insertNode, isContainer, moveNode, removeNode, updateNode } from '../lib/tree';
import ChoicesEditor from './ChoicesEditor';
import Dashicon from './Dashicon';

/**
 * Name the field had when the module was loaded, if any.
 *
 * @param {Object} node Node.
 * @return {string|null} Original name.
 */
function originalName( node ) {
	if ( ! node.origin ) {
		return null;
	}

	if ( node.origin.kind === 'row' ) {
		return node.origin.raw.field_name;
	}

	try {
		return JSON.parse( node.origin.sig )[ 0 ];
	} catch ( error ) {
		return null;
	}
}

/**
 * Copy text to the clipboard.
 *
 * @param {string} text Text.
 * @return {Promise} Result.
 */
function copyText( text ) {
	if ( window.navigator.clipboard && window.isSecureContext ) {
		return window.navigator.clipboard.writeText( text );
	}

	const textarea = document.createElement( 'textarea' );
	textarea.value = text;
	textarea.setAttribute( 'readonly', '' );
	textarea.style.position = 'fixed';
	textarea.style.top = '-9999px';
	document.body.appendChild( textarea );
	textarea.select();
	document.execCommand( 'copy' );
	textarea.remove();

	return Promise.resolve();
}

/**
 * Repeaters that contain a field, outermost first.
 *
 * @param {Object[]} fields Field tree.
 * @param {Object}   parent Direct parent node, or null.
 * @return {Object[]} Ancestor nodes.
 */
function ancestorsOf( fields, parent ) {
	const chain = [];
	let current = parent;

	while ( current ) {
		chain.unshift( current );
		const found = findNode( fields, current.id );
		current = found ? found.parent : null;
	}

	return chain;
}

/**
 * @param {Object}   props
 * @param {Object[]} props.fields          Whole field tree (for breadcrumb and previous/next).
 * @param {Object}   props.location        { node, parent, index, siblings } of the selected field.
 * @param {Function} props.onFieldsChange  ( updater, key? ) => void.
 * @param {Function} props.onSelect        Open a field id (or null to close and deselect).
 * @param {Function} props.onBack          Return to the field list, keeping the selection.
 * @param {Object[]} props.errors          Validation errors for this field.
 * @param {boolean}  props.isSavedModule   Whether the module exists on the server.
 * @param {Function} props.onInsertSnippet Insert a snippet into the HTML editor.
 */
export default function FieldInspector( { fields, location, onFieldsChange, onSelect, onBack, errors, isSavedModule, onInsertSnippet } ) {
	const { node, parent, index, siblings } = location;
	const [ copied, setCopied ] = useState( false );
	const rootRef = useRef( null );
	const ancestors = useMemo( () => ancestorsOf( fields, parent ), [ fields, parent ] );
	const order = useMemo( () => flattenTree( fields ).map( ( item ) => item.id ), [ fields ] );
	const position = order.indexOf( node.id );
	const previousId = position > 0 ? order[ position - 1 ] : null;
	const nextId = position >= 0 && position < order.length - 1 ? order[ position + 1 ] : null;
	const tags = fieldTags( node );

	// Focus the panel when it opens so Escape and Alt+arrows work straight away.
	useEffect( () => {
		if ( rootRef.current && ! rootRef.current.contains( rootRef.current.ownerDocument.activeElement ) ) {
			rootRef.current.focus( { preventScroll: true } );
		}
	}, [] );

	const onKeyDown = ( event ) => {
		if ( event.key === 'Escape' && ! event.defaultPrevented ) {
			event.preventDefault();
			onBack();
		} else if (
			event.altKey &&
			( event.key === 'ArrowUp' || event.key === 'ArrowDown' ) &&
			// Alt+Down opens a native dropdown; leave that alone.
			event.target.tagName !== 'SELECT'
		) {
			const target = event.key === 'ArrowUp' ? previousId : nextId;

			event.preventDefault();

			if ( target ) {
				onSelect( target );
			}
		}
	};
	const isTopLevel = ! parent;
	const info = getTypeInfo( node.type );
	const name = templateName( node );
	const snippet = buildSnippet( node );
	const oldName = originalName( node );
	const renamed = isSavedModule && oldName !== null && oldName !== node.name;
	const previousSibling = index > 0 ? siblings[ index - 1 ] : null;

	const patch = ( changes, key ) => {
		onFieldsChange(
			( current ) => updateNode( current, node.id, ( item ) => ( { ...item, ...changes } ) ),
			key ? `${ node.id }:${ key }` : undefined
		);
	};

	const move = ( parentId, targetIndex ) => {
		onFieldsChange( ( current ) => moveNode( current, node.id, parentId, targetIndex ) );
	};

	const moveOut = () => {
		onFieldsChange( ( current ) => {
			const parentLocation = findNode( current, parent.id );

			if ( ! parentLocation ) {
				return current;
			}

			return moveNode( current, node.id, parentLocation.parent ? parentLocation.parent.id : null, parentLocation.index + 1 );
		} );
	};

	const duplicate = () => {
		const copy = cloneNodeAsNew( node );
		copy.name = node.name ? normalizeFieldName( node.name + '_copy' ) : '';
		copy.label = node.label
			? sprintf(
					/* translators: %s: field label. */
					__( '%s (copy)', 'secure-custom-module-builder' ),
					node.label
			  )
			: '';
		onFieldsChange( ( current ) => insertNode( current, parent ? parent.id : null, index + 1, copy ) );
		onSelect( copy.id );
	};

	const remove = () => {
		if (
			isContainer( node ) &&
			node.children.length &&
			// eslint-disable-next-line no-alert
			! window.confirm( __( 'Delete this repeater and every field inside it?', 'secure-custom-module-builder' ) )
		) {
			return;
		}

		onFieldsChange( ( current ) => removeNode( current, node.id ) );
		onSelect( null );
	};

	const typeOptions = FIELD_TYPE_GROUPS.flatMap( ( group ) =>
		group.types.map( ( item ) => ( { value: item.type, label: item.label } ) )
	);

	if ( ! typeOptions.some( ( option ) => option.value === node.type ) ) {
		typeOptions.push( { value: node.type, label: node.type } );
	}

	const changeType = ( type ) => {
		const changes = { type };

		if ( type === 'select' && ! node.choices.length ) {
			changes.choices = [ { value: 'option_1', label: __( 'Option 1', 'secure-custom-module-builder' ) } ];
		}

		patch( changes );
	};

	const renderDefaultControl = () => {
		if ( node.type === 'repeater' ) {
			return null;
		}

		if ( ! isTopLevel ) {
			return node.defaultValue ? (
				<p className="scmb-help">
					{ __( 'Fields inside a repeater cannot have a default value, so this field\'s default will not be saved.', 'secure-custom-module-builder' ) }
				</p>
			) : null;
		}

		if ( node.type === 'select' ) {
			return (
				<SelectControl
					__next40pxDefaultSize
					__nextHasNoMarginBottom
					label={ __( 'Default choice', 'secure-custom-module-builder' ) }
					value={ node.defaultValue }
					options={ [
						{ value: '', label: __( '— None —', 'secure-custom-module-builder' ) },
						...node.choices.map( ( choice ) => ( { value: choice.value, label: choice.label || choice.value } ) ),
						...( node.defaultValue && ! node.choices.some( ( c ) => c.value === node.defaultValue )
							? [ { value: node.defaultValue, label: node.defaultValue } ]
							: [] ),
					] }
					onChange={ ( value ) => patch( { defaultValue: value } ) }
				/>
			);
		}

		if ( node.type === 'true_false' ) {
			return (
				<ToggleControl
					__nextHasNoMarginBottom
					label={ __( 'On by default', 'secure-custom-module-builder' ) }
					checked={ [ '1', 'true', 'yes', 'y' ].includes( String( node.defaultValue ).trim().toLowerCase() ) }
					onChange={ ( checked ) => patch( { defaultValue: checked ? '1' : '' } ) }
				/>
			);
		}

		return (
			<TextControl
				__next40pxDefaultSize
				__nextHasNoMarginBottom
				label={ node.type === 'image' ? __( 'Default image ID', 'secure-custom-module-builder' ) : __( 'Default value', 'secure-custom-module-builder' ) }
				help={ __( 'Pre-filled when the block is inserted. Also used in the live preview.', 'secure-custom-module-builder' ) }
				value={ node.defaultValue }
				onChange={ ( value ) => patch( { defaultValue: value }, 'default' ) }
			/>
		);
	};

	const insertTag = ( text ) => onInsertSnippet( text );

	const copySnippet = () =>
		copyText( snippet ).then( () => {
			setCopied( true );
			window.setTimeout( () => setCopied( false ), 1200 );
		} );

	const dragText = ( text ) => ( event ) => {
		event.dataTransfer.setData( 'text/plain', text );
		event.dataTransfer.effectAllowed = 'copy';
	};

	const hasAdvanced =
		siblings.length > 1 || !! parent || ( previousSibling && isContainer( previousSibling ) ) || ( node.extraOptions && node.extraOptions.length );

	return (
		// eslint-disable-next-line jsx-a11y/no-noninteractive-element-interactions
		<section
			className="scmb-inspector"
			ref={ rootRef }
			tabIndex={ -1 }
			onKeyDown={ onKeyDown }
			aria-label={ sprintf(
				/* translators: %s: field label. */
				__( 'Settings for %s', 'secure-custom-module-builder' ),
				node.label || name || __( 'Untitled field', 'secure-custom-module-builder' )
			) }
		>
			<div className="scmb-inspector__header">
				<Button
					size="compact"
					className="scmb-inspector__back"
					onClick={ onBack }
					label={ __( 'Back to all fields (Esc)', 'secure-custom-module-builder' ) }
					showTooltip
				>
					<Dashicon icon="arrow-left-alt2" />
					<span>{ __( 'Fields', 'secure-custom-module-builder' ) }</span>
				</Button>
				<div className="scmb-inspector__nav">
					<Button
						size="small"
						disabled={ ! previousId }
						onClick={ () => onSelect( previousId ) }
						label={ __( 'Previous field (Alt+Up)', 'secure-custom-module-builder' ) }
						showTooltip
					>
						<Dashicon icon="arrow-up-alt2" />
					</Button>
					<Button
						size="small"
						disabled={ ! nextId }
						onClick={ () => onSelect( nextId ) }
						label={ __( 'Next field (Alt+Down)', 'secure-custom-module-builder' ) }
						showTooltip
					>
						<Dashicon icon="arrow-down-alt2" />
					</Button>
				</div>
			</div>

			<div className="scmb-inspector__title">
				<Dashicon icon={ info.icon } />
				<div className="scmb-inspector__title-text">
					{ ancestors.length ? (
						<nav className="scmb-inspector__crumbs" aria-label={ __( 'Parent repeaters', 'secure-custom-module-builder' ) }>
							{ ancestors.map( ( ancestor ) => (
								<span key={ ancestor.id }>
									<button type="button" className="scmb-inspector__crumb" onClick={ () => onSelect( ancestor.id ) }>
										{ ancestor.label || templateName( ancestor ) || __( 'Untitled field', 'secure-custom-module-builder' ) }
									</button>
									<span aria-hidden="true"> › </span>
								</span>
							) ) }
						</nav>
					) : null }
					<h3>{ node.label || __( 'Untitled field', 'secure-custom-module-builder' ) }</h3>
				</div>
				<span className="scmb-inspector__type">{ info.label }</span>
			</div>

			<div className="scmb-inspector__body">
				{ errors.map( ( error, i ) => (
					<Notice key={ i } status="error" isDismissible={ false }>
						{ error.message }
					</Notice>
				) ) }

				<div className="scmb-inspector__row">
					<TextControl
						__next40pxDefaultSize
						__nextHasNoMarginBottom
						label={ __( 'Label', 'secure-custom-module-builder' ) }
						help={ __( 'Shown to editors in the block sidebar.', 'secure-custom-module-builder' ) }
						value={ node.label }
						onChange={ ( value ) => {
							const changes = { label: value.replace( /[\r\n]+/g, ' ' ) };

							if ( node.nameAuto ) {
								changes.name = normalizeFieldName( value );
							}

							patch( changes, 'label' );
						} }
					/>

					<TextControl
						__next40pxDefaultSize
						__nextHasNoMarginBottom
						className="scmb-input--code"
						label={ __( 'Field name', 'secure-custom-module-builder' ) }
						help={ __( 'Lowercase letters, numbers, and underscores.', 'secure-custom-module-builder' ) }
						value={ node.name }
						onChange={ ( value ) => patch( { name: normalizeFieldNameWhileTyping( value ), nameAuto: false }, 'name' ) }
						onBlur={ () => {
							const normalized = normalizeFieldName( node.name );

							if ( normalized !== node.name && ! ( oldName !== null && node.name === oldName ) ) {
								patch( { name: normalized } );
							}
						} }
					/>
				</div>

				{ renamed ? (
					<Notice status="warning" isDismissible={ false }>
						{ sprintf(
							/* translators: %s: previous field name. */
							__( 'Renamed from "%s". Blocks already on your pages keep their content under the old name, so that content will not show until it is entered again.', 'secure-custom-module-builder' ),
							oldName
						) }{ ' ' }
						<Button variant="link" onClick={ () => patch( { name: oldName } ) }>
							{ __( 'Undo rename', 'secure-custom-module-builder' ) }
						</Button>
					</Notice>
				) : null }

				<div className="scmb-inspector__row scmb-inspector__row--type">
					<SelectControl
						__next40pxDefaultSize
						__nextHasNoMarginBottom
						label={ __( 'Field type', 'secure-custom-module-builder' ) }
						value={ node.type }
						options={ typeOptions }
						onChange={ changeType }
					/>

					<ToggleControl
						__nextHasNoMarginBottom
						label={ __( 'Required', 'secure-custom-module-builder' ) }
						checked={ node.required }
						onChange={ ( checked ) => patch( { required: checked } ) }
					/>
				</div>

				{ node.type === 'select' ? (
					<>
						<ChoicesEditor choices={ node.choices } onChange={ ( choices ) => patch( { choices }, 'choices' ) } />
						<ToggleControl
							__nextHasNoMarginBottom
							label={ __( 'Allow an empty selection', 'secure-custom-module-builder' ) }
							checked={ node.allowNull }
							onChange={ ( checked ) => patch( { allowNull: checked } ) }
						/>
					</>
				) : null }

				{ renderDefaultControl() }

				{ node.type === 'repeater' ? (
					<>
						<TextControl
							__next40pxDefaultSize
							__nextHasNoMarginBottom
							type="number"
							min={ 0 }
							label={ __( 'Maximum rows', 'secure-custom-module-builder' ) }
							help={ __( '0 or empty means unlimited.', 'secure-custom-module-builder' ) }
							value={ node.max ? String( node.max ) : '' }
							onChange={ ( value ) => patch( { max: Math.max( 0, parseInt( value, 10 ) || 0 ) }, 'max' ) }
						/>
						{ node.children.length ? (
							<div className="scmb-inspector__children">
								<div className="scmb-snippet__label">
									{ sprintf(
										/* translators: %d: number of fields. */
										__( 'Fields inside (%d)', 'secure-custom-module-builder' ),
										node.children.length
									) }
								</div>
								<ul>
									{ node.children.map( ( child ) => (
										<li key={ child.id }>
											<button type="button" onClick={ () => onSelect( child.id ) }>
												<Dashicon icon={ getTypeInfo( child.type ).icon } />
												<span>{ child.label || <em>{ __( 'Untitled field', 'secure-custom-module-builder' ) }</em> }</span>
												<code>{ templateName( child ) || '—' }</code>
											</button>
										</li>
									) ) }
								</ul>
							</div>
						) : (
							<p className="scmb-help">
								{ __( 'Empty repeater. Go back to the field list and click a field type while it is selected, or drag a field under it and to the right.', 'secure-custom-module-builder' ) }
							</p>
						) }
						{ node.invalidLines ? (
							<Notice status="warning" isDismissible={ false }>
								{ sprintf(
									/* translators: %d: number of lines. */
									__( '%d sub-field lines in this repeater could not be read and are ignored on the site. They will be removed if you change this repeater.', 'secure-custom-module-builder' ),
									node.invalidLines
								) }
							</Notice>
						) : null }
					</>
				) : null }

				{ tags.length ? (
					<div className="scmb-tags">
						<div className="scmb-snippet__label">{ __( 'Template tags', 'secure-custom-module-builder' ) }</div>
						<ul className="scmb-tags__list">
							{ tags.map( ( item ) => (
								<li key={ item.tag }>
									<button
										type="button"
										className="scmb-tags__tag"
										draggable
										onDragStart={ dragText( item.insert || item.tag ) }
										onClick={ () => insertTag( item.insert || item.tag ) }
										title={ __( 'Click to insert into the HTML template, or drag it there', 'secure-custom-module-builder' ) }
									>
										<code>{ item.tag }</code>
									</button>
									<span className="scmb-tags__hint">{ item.hint }</span>
								</li>
							) ) }
						</ul>
						{ ! isTopLevel ? (
							<p className="scmb-help">
								{ sprintf(
									/* translators: %s: parent repeater template name. */
									__( 'Use these inside the {{#%s}} loop.', 'secure-custom-module-builder' ),
									templateName( parent )
								) }
							</p>
						) : null }
					</div>
				) : null }

				{ snippet ? (
					<div className="scmb-snippet">
						<div className="scmb-snippet__label">{ __( 'Starter markup', 'secure-custom-module-builder' ) }</div>
						<pre
							className="scmb-snippet__code"
							draggable
							onDragStart={ dragText( snippet ) }
							title={ __( 'Drag into the HTML template', 'secure-custom-module-builder' ) }
						>
							{ snippet }
						</pre>
						<div className="scmb-snippet__actions">
							<Button variant="secondary" size="small" onClick={ () => onInsertSnippet( snippet ) }>
								{ __( 'Insert into HTML', 'secure-custom-module-builder' ) }
							</Button>
							<Button variant="tertiary" size="small" onClick={ copySnippet }>
								{ copied ? __( 'Copied', 'secure-custom-module-builder' ) : __( 'Copy', 'secure-custom-module-builder' ) }
							</Button>
						</div>
					</div>
				) : null }

				{ hasAdvanced ? (
					<details className="scmb-inspector__advanced">
						<summary>{ __( 'Advanced', 'secure-custom-module-builder' ) }</summary>
						<div className="scmb-inspector__advanced-body">
							<div className="scmb-snippet__label">{ __( 'Position', 'secure-custom-module-builder' ) }</div>
							<div className="scmb-inspector__buttons">
								<Button variant="secondary" size="small" disabled={ index === 0 } onClick={ () => move( parent ? parent.id : null, index - 1 ) }>
									<Dashicon icon="arrow-up-alt2" />
									{ __( 'Up', 'secure-custom-module-builder' ) }
								</Button>
								<Button variant="secondary" size="small" disabled={ index === siblings.length - 1 } onClick={ () => move( parent ? parent.id : null, index + 1 ) }>
									<Dashicon icon="arrow-down-alt2" />
									{ __( 'Down', 'secure-custom-module-builder' ) }
								</Button>
								{ parent ? (
									<Button variant="secondary" size="small" onClick={ moveOut }>
										<Dashicon icon="arrow-left-alt2" />
										{ __( 'Out of repeater', 'secure-custom-module-builder' ) }
									</Button>
								) : null }
								{ previousSibling && isContainer( previousSibling ) ? (
									<Button
										variant="secondary"
										size="small"
										onClick={ () => move( previousSibling.id, previousSibling.children.length ) }
									>
										<Dashicon icon="arrow-right-alt2" />
										{ sprintf(
											/* translators: %s: repeater label. */
											__( 'Into "%s"', 'secure-custom-module-builder' ),
											previousSibling.label || templateName( previousSibling )
										) }
									</Button>
								) : null }
							</div>
							{ node.extraOptions && node.extraOptions.length ? (
								<p className="scmb-help">
									{ __( 'Other options kept as is:', 'secure-custom-module-builder' ) } <code>{ node.extraOptions.join( '|' ) }</code>
								</p>
							) : null }
						</div>
					</details>
				) : null }
			</div>

			<div className="scmb-inspector__footer">
				<Button variant="secondary" size="small" onClick={ duplicate }>
					{ __( 'Duplicate', 'secure-custom-module-builder' ) }
				</Button>
				<Button variant="secondary" size="small" isDestructive onClick={ remove }>
					{ __( 'Delete field', 'secure-custom-module-builder' ) }
				</Button>
			</div>
		</section>
	);
}
