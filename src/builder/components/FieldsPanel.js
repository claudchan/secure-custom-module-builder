/**
 * Fields panel: draggable field-type palette, sortable/nestable field tree,
 * and the selected field's settings.
 */
import { __, sprintf } from '@wordpress/i18n';
import { useEffect, useMemo, useRef, useState } from '@wordpress/element';
import { Button } from '@wordpress/components';
import {
	DndContext,
	DragOverlay,
	KeyboardSensor,
	PointerSensor,
	closestCenter,
	useDraggable,
	useDroppable,
	useSensor,
	useSensors,
} from '@dnd-kit/core';
import {
	SortableContext,
	arrayMove,
	sortableKeyboardCoordinates,
	useSortable,
	verticalListSortingStrategy,
} from '@dnd-kit/sortable';
import { CSS } from '@dnd-kit/utilities';
import { FIELD_TYPE_GROUPS, getTypeInfo } from '../lib/catalog';
import { createFieldNode, templateName } from '../lib/model';
import {
	INDENT_WIDTH,
	buildTree,
	findNode,
	flattenTree,
	getProjection,
	insertNode,
	isContainer,
	removeChildrenOf,
} from '../lib/tree';
import Dashicon from './Dashicon';
import FieldInspector from './FieldInspector';

const PALETTE_PREFIX = 'palette:';
const END_ZONE = 'scmb-tree-end';

const isPaletteId = ( id ) => typeof id === 'string' && id.startsWith( PALETTE_PREFIX );
const paletteType = ( id ) => String( id ).slice( PALETTE_PREFIX.length );

/**
 * One draggable field type in the palette.
 *
 * @param {Object}   props
 * @param {Object}   props.item  Type info.
 * @param {Function} props.onAdd Add on click.
 */
function PaletteItem( { item, onAdd } ) {
	const { setNodeRef, listeners, isDragging } = useDraggable( { id: PALETTE_PREFIX + item.type } );

	return (
		<button
			type="button"
			ref={ setNodeRef }
			className={ 'scmb-palette__item' + ( isDragging ? ' is-dragging' : '' ) }
			onPointerDown={ listeners?.onPointerDown }
			onClick={ () => onAdd( item.type ) }
			title={ __( 'Click to add, or drag into the field list', 'secure-custom-module-builder' ) }
		>
			<Dashicon icon={ item.icon } />
			<span>{ item.label }</span>
		</button>
	);
}

/**
 * One row of the field tree.
 *
 * @param {Object}   props
 * @param {Object}   props.item         Flat item.
 * @param {number}   props.depth        Depth to show (projected while dragging).
 * @param {boolean}  props.selected     Whether selected.
 * @param {boolean}  props.hasError     Whether the field has a validation error.
 * @param {Function} props.onSelect     Select handler.
 * @param {?number}  props.indicatorDepth Depth of a palette drop indicator above this row.
 */
function TreeRow( { item, depth, selected, hasError, onSelect, indicatorDepth } ) {
	const { attributes, listeners, setNodeRef, transform, transition, isDragging } = useSortable( { id: item.id } );
	const { node } = item;
	const info = getTypeInfo( node.type );
	// The row starts pointer drags; the handle only adds keyboard dragging so
	// a pointer press on it doesn't start the drag twice as it bubbles.
	const { onPointerDown, ...keyboardListeners } = listeners || {};
	const name = templateName( node );
	const childCount = isContainer( node ) ? node.children.length : 0;

	return (
		<li
			ref={ setNodeRef }
			data-field-id={ item.id }
			className={
				'scmb-tree__item' +
				( selected ? ' is-selected' : '' ) +
				( isDragging ? ' is-dragging' : '' ) +
				( hasError ? ' has-error' : '' )
			}
			style={ { transform: CSS.Translate.toString( transform ), transition } }
		>
			{ null !== indicatorDepth && undefined !== indicatorDepth ? (
				<div className="scmb-tree__indicator" style={ { marginLeft: indicatorDepth * INDENT_WIDTH } } />
			) : null }
			<div
				className="scmb-tree__row"
				style={ { paddingLeft: 4 + depth * INDENT_WIDTH } }
				onPointerDown={ onPointerDown }
			>
				<button
					type="button"
					className="scmb-tree__handle"
					{ ...attributes }
					{ ...keyboardListeners }
					aria-label={ sprintf(
						/* translators: %s: field label. */
						__( 'Move %s', 'secure-custom-module-builder' ),
						node.label || name
					) }
				>
					<Dashicon icon="move" />
				</button>
				<button type="button" className="scmb-tree__label" onClick={ () => onSelect( node.id ) } aria-pressed={ selected }>
					<Dashicon icon={ info.icon } className="scmb-tree__type" />
					<span className="scmb-tree__text">
						<span className="scmb-tree__title">
							{ node.label || <em>{ __( 'Untitled field', 'secure-custom-module-builder' ) }</em> }
							{ node.required ? <span className="scmb-tree__required" aria-label={ __( 'required', 'secure-custom-module-builder' ) }>*</span> : null }
						</span>
						<code className="scmb-tree__name">{ name || '—' }</code>
					</span>
					{ isContainer( node ) ? (
						<span className="scmb-tree__badge">
							{ sprintf(
								/* translators: %d: number of fields inside a repeater. */
								__( '%d inside', 'secure-custom-module-builder' ),
								childCount
							) }
						</span>
					) : null }
					{ hasError ? <Dashicon icon="warning" className="scmb-tree__warning" /> : null }
				</button>
			</div>
			{ isContainer( node ) && ! childCount && ! isDragging ? (
				<div className="scmb-tree__empty-repeater" style={ { marginLeft: 4 + ( depth + 1 ) * INDENT_WIDTH } }>
					{ __( 'Drag fields here (drag right to nest)', 'secure-custom-module-builder' ) }
				</div>
			) : null }
		</li>
	);
}

/**
 * Drop zone at the end of the list.
 *
 * @param {Object}  props
 * @param {boolean} props.isEmpty Whether the list is empty.
 * @param {boolean} props.active  Whether something is being dragged.
 */
function EndZone( { isEmpty, active } ) {
	const { setNodeRef, isOver } = useDroppable( { id: END_ZONE } );

	if ( ! isEmpty && ! active ) {
		return null;
	}

	return (
		<div ref={ setNodeRef } className={ 'scmb-tree__end' + ( isOver ? ' is-over' : '' ) + ( isEmpty ? ' is-empty' : '' ) }>
			{ isEmpty
				? __( 'No fields yet. Click a field type above or drag it here.', 'secure-custom-module-builder' )
				: __( 'Drop here to add at the end', 'secure-custom-module-builder' ) }
		</div>
	);
}

/**
 * @param {Object}   props
 * @param {Object[]} props.fields          Field tree.
 * @param {Function} props.onFieldsChange  ( updater, key? ) => void.
 * @param {?string}  props.selectedId      Selected field id.
 * @param {boolean}  props.fieldOpen       Whether the selected field's settings fill the panel.
 * @param {Function} props.onSelect        Open a field id's settings (or null to close and deselect).
 * @param {Function} props.onBack          Return to the list, keeping the selection.
 * @param {Object[]} props.errors          Validation errors.
 * @param {boolean}  props.isSavedModule   Whether the module exists on the server.
 * @param {Function} props.onInsertSnippet Insert a snippet into the HTML editor.
 */
export default function FieldsPanel( { fields, onFieldsChange, selectedId, fieldOpen, onSelect, onBack, errors, isSavedModule, onInsertSnippet } ) {
	const rootRef = useRef( null );
	const wasOpen = useRef( fieldOpen );
	const [ paletteOpen, setPaletteOpen ] = useState( fields.length === 0 );

	// Coming back from a field's settings: put focus on that field's row again.
	useEffect( () => {
		if ( wasOpen.current && ! fieldOpen && selectedId && rootRef.current ) {
			const row = rootRef.current.querySelector( `[data-field-id="${ selectedId }"] .scmb-tree__label` );

			if ( row ) {
				row.scrollIntoView( { block: 'nearest' } );
				row.focus( { preventScroll: true } );
			}
		}

		wasOpen.current = fieldOpen;
	}, [ fieldOpen, selectedId ] );
	const [ activeId, setActiveId ] = useState( null );
	const [ overId, setOverId ] = useState( null );
	const [ offsetLeft, setOffsetLeft ] = useState( 0 );

	const sensors = useSensors(
		useSensor( PointerSensor, { activationConstraint: { distance: 5 } } ),
		useSensor( KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates } )
	);

	const errorIds = useMemo( () => new Set( errors.map( ( error ) => error.id ).filter( Boolean ) ), [ errors ] );

	const visibleItems = useMemo( () => {
		const items = flattenTree( fields );
		return activeId && ! isPaletteId( activeId ) ? removeChildrenOf( items, [ activeId ] ) : items;
	}, [ fields, activeId ] );

	const projectionItems = useMemo( () => {
		if ( ! isPaletteId( activeId ) ) {
			return visibleItems;
		}

		return [ ...visibleItems, { id: activeId, parentId: null, depth: 0, node: createFieldNode( paletteType( activeId ) ) } ];
	}, [ visibleItems, activeId ] );

	// Includes over === active: dragging sideways in place changes the depth.
	const projected =
		activeId && overId && overId !== END_ZONE
			? getProjection( projectionItems, activeId, overId, offsetLeft )
			: null;

	const selected = selectedId ? findNode( fields, selectedId ) : null;

	const resetDrag = () => {
		setActiveId( null );
		setOverId( null );
		setOffsetLeft( 0 );
	};

	/**
	 * Where a new field goes when added by clicking: inside the selected
	 * repeater, after the selected field, or at the end.
	 *
	 * @param {string} type Field type.
	 */
	const addField = ( type ) => {
		const node = createFieldNode( type );

		onFieldsChange( ( current ) => {
			const location = selectedId ? findNode( current, selectedId ) : null;

			if ( ! location ) {
				return [ ...current, node ];
			}

			if ( isContainer( location.node ) ) {
				return insertNode( current, location.node.id, location.node.children.length, node );
			}

			return insertNode( current, location.parent ? location.parent.id : null, location.index + 1, node );
		} );
		onSelect( node.id );
	};

	const handleDragEnd = ( { active, over } ) => {
		const dropProjection = projected;
		resetDrag();

		if ( ! over ) {
			return;
		}

		if ( isPaletteId( active.id ) ) {
			const node = createFieldNode( paletteType( active.id ) );

			onFieldsChange( ( current ) => {
				if ( over.id === END_ZONE || ! dropProjection ) {
					return [ ...current, node ];
				}

				const items = flattenTree( current );
				const index = items.findIndex( ( item ) => item.id === over.id );

				items.splice( index < 0 ? items.length : index, 0, {
					id: node.id,
					parentId: dropProjection.parentId,
					depth: dropProjection.depth,
					node,
				} );

				return buildTree( items );
			} );
			onSelect( node.id );
			return;
		}

		onFieldsChange( ( current ) => {
			const items = flattenTree( current );
			const activeIndex = items.findIndex( ( item ) => item.id === active.id );

			if ( activeIndex < 0 ) {
				return current;
			}

			if ( over.id === END_ZONE ) {
				items[ activeIndex ] = { ...items[ activeIndex ], parentId: null, depth: 0 };
				return buildTree( arrayMove( items, activeIndex, items.length - 1 ) );
			}

			if ( ! dropProjection && over.id !== active.id ) {
				return current;
			}

			const overIndex = items.findIndex( ( item ) => item.id === over.id );
			const projection = dropProjection || { parentId: items[ activeIndex ].parentId, depth: items[ activeIndex ].depth };

			items[ activeIndex ] = { ...items[ activeIndex ], parentId: projection.parentId, depth: projection.depth };

			return buildTree( arrayMove( items, activeIndex, overIndex < 0 ? activeIndex : overIndex ) );
		} );
	};

	const activeLabel = ( () => {
		if ( ! activeId ) {
			return '';
		}

		if ( isPaletteId( activeId ) ) {
			return getTypeInfo( paletteType( activeId ) ).label;
		}

		const found = findNode( fields, activeId );
		return found ? found.node.label || templateName( found.node ) || __( 'Untitled field', 'secure-custom-module-builder' ) : '';
	} )();

	if ( fieldOpen && selected ) {
		return (
			<div className="scmb-fields">
				<FieldInspector
					key={ selected.node.id }
					fields={ fields }
					location={ selected }
					onFieldsChange={ onFieldsChange }
					onSelect={ onSelect }
					onBack={ onBack }
					errors={ errors.filter( ( error ) => error.id === selected.node.id ) }
					isSavedModule={ isSavedModule }
					onInsertSnippet={ onInsertSnippet }
				/>
			</div>
		);
	}

	return (
		<div className="scmb-fields" ref={ rootRef }>
			<DndContext
				sensors={ sensors }
				collisionDetection={ closestCenter }
				onDragStart={ ( { active } ) => {
					setActiveId( active.id );
					setOverId( isPaletteId( active.id ) ? null : active.id );
				} }
				onDragMove={ ( { delta } ) => setOffsetLeft( delta.x ) }
				onDragOver={ ( { over } ) => setOverId( over ? over.id : null ) }
				onDragEnd={ handleDragEnd }
				onDragCancel={ resetDrag }
			>
				<div className="scmb-fields__list">
					<div className="scmb-fields__toolbar">
						<Button
							variant={ paletteOpen ? 'secondary' : 'primary' }
							size="compact"
							aria-expanded={ paletteOpen }
							onClick={ () => setPaletteOpen( ! paletteOpen ) }
						>
							<Dashicon icon={ paletteOpen ? 'minus' : 'plus-alt2' } />
							{ __( 'Add field', 'secure-custom-module-builder' ) }
						</Button>
						<span className="scmb-fields__count">
							{ sprintf(
								/* translators: %d: number of top-level fields. */
								__( '%d fields', 'secure-custom-module-builder' ),
								fields.length
							) }
						</span>
					</div>

					{ paletteOpen ? (
						<div className="scmb-palette">
							{ FIELD_TYPE_GROUPS.map( ( group ) => (
								<div key={ group.label } className="scmb-palette__group">
									<div className="scmb-palette__group-label">{ group.label }</div>
									<div className="scmb-palette__items">
										{ group.types.map( ( item ) => (
											<PaletteItem key={ item.type } item={ item } onAdd={ addField } />
										) ) }
									</div>
								</div>
							) ) }
							<p className="scmb-palette__hint">
								{ selected && isContainer( selected.node )
									? __( 'Clicking adds the field inside the selected repeater.', 'secure-custom-module-builder' )
									: __( 'Click to add below the selected field, or drag into the list.', 'secure-custom-module-builder' ) }
							</p>
						</div>
					) : null }

					<div className="scmb-fields__scroll">
					<SortableContext items={ visibleItems.map( ( item ) => item.id ) } strategy={ verticalListSortingStrategy }>
						<ul className="scmb-tree" aria-label={ __( 'Module fields', 'secure-custom-module-builder' ) }>
							{ visibleItems.map( ( item ) => {
								const isActive = item.id === activeId;
								const showPaletteIndicator = isPaletteId( activeId ) && item.id === overId && projected;

								return (
									<TreeRow
										key={ item.id }
										item={ item }
										depth={ isActive && projected ? projected.depth : item.depth }
										selected={ item.id === selectedId }
										hasError={ errorIds.has( item.id ) }
										onSelect={ onSelect }
										indicatorDepth={ showPaletteIndicator ? projected.depth : null }
									/>
								);
							} ) }
						</ul>
					</SortableContext>
					<EndZone isEmpty={ fields.length === 0 } active={ !! activeId } />
					{ fields.length > 1 ? (
						<p className="scmb-fields__hint">
							{ __( 'Drag to reorder. Drag right under a repeater to nest a field inside it.', 'secure-custom-module-builder' ) }
						</p>
					) : null }
					</div>
				</div>

				<DragOverlay dropAnimation={ null }>
					{ activeId ? (
						<div className="scmb-tree__overlay">
							<Dashicon icon={ isPaletteId( activeId ) ? getTypeInfo( paletteType( activeId ) ).icon : 'move' } />
							{ activeLabel }
						</div>
					) : null }
				</DragOverlay>
			</DndContext>
		</div>
	);
}
