/**
 * Immutable helpers for the field tree (top-level fields with nested repeater children).
 */
import { arrayMove } from '@dnd-kit/sortable';

export const INDENT_WIDTH = 18;

/**
 * Whether a node can contain child fields.
 *
 * @param {Object} node Node.
 * @return {boolean} Is a repeater.
 */
export function isContainer( node ) {
	return !! node && node.type === 'repeater';
}

/**
 * Flatten a tree into display order.
 *
 * @param {Object[]}    nodes    Nodes.
 * @param {string|null} parentId Parent id.
 * @param {number}      depth    Depth.
 * @return {Array<{id:string,parentId:?string,depth:number,node:Object}>} Items.
 */
export function flattenTree( nodes, parentId = null, depth = 0 ) {
	return nodes.reduce( ( items, node ) => {
		items.push( { id: node.id, parentId, depth, node } );

		if ( isContainer( node ) ) {
			items.push( ...flattenTree( node.children, node.id, depth + 1 ) );
		}

		return items;
	}, [] );
}

/**
 * Rebuild a tree from flat items (uses parentId; order is preserved).
 *
 * @param {Array} items Flat items.
 * @return {Object[]} Nodes.
 */
export function buildTree( items ) {
	const root = [];
	const byId = new Map();

	items.forEach( ( item ) => {
		byId.set( item.id, { ...item.node, children: [] } );
	} );

	items.forEach( ( item ) => {
		const node = byId.get( item.id );
		const parent = item.parentId ? byId.get( item.parentId ) : null;

		( parent ? parent.children : root ).push( node );
	} );

	return root;
}

/**
 * Remove the descendants of the given ids from a flat list.
 *
 * @param {Array}    items Flat items.
 * @param {string[]} ids   Ids whose children to hide.
 * @return {Array} Filtered items.
 */
export function removeChildrenOf( items, ids ) {
	const excluded = new Set( ids );

	return items.filter( ( item ) => {
		if ( item.parentId && excluded.has( item.parentId ) ) {
			excluded.add( item.id );
			return false;
		}

		return true;
	} );
}

/**
 * Project where a dragged item would land, including its depth.
 *
 * @param {Array}  items           Visible flat items (active item included).
 * @param {string} activeId        Dragged id.
 * @param {string} overId          Hovered id.
 * @param {number} dragOffset      Horizontal drag offset in px.
 * @param {number} indentationWidth Indent per level in px.
 * @return {{depth:number,parentId:?string}|null} Projection.
 */
export function getProjection( items, activeId, overId, dragOffset, indentationWidth = INDENT_WIDTH ) {
	const overIndex = items.findIndex( ( item ) => item.id === overId );
	const activeIndex = items.findIndex( ( item ) => item.id === activeId );

	if ( overIndex < 0 || activeIndex < 0 ) {
		return null;
	}

	const activeItem = items[ activeIndex ];
	const newItems = arrayMove( items, activeIndex, overIndex );
	const previousItem = newItems[ overIndex - 1 ];
	const nextItem = newItems[ overIndex + 1 ];
	const dragDepth = Math.round( dragOffset / indentationWidth );
	const projectedDepth = activeItem.depth + dragDepth;
	let maxDepth = 0;

	if ( previousItem ) {
		maxDepth = isContainer( previousItem.node ) ? previousItem.depth + 1 : previousItem.depth;
	}

	const minDepth = nextItem ? nextItem.depth : 0;
	let depth = projectedDepth;

	if ( depth >= maxDepth ) {
		depth = maxDepth;
	} else if ( depth < minDepth ) {
		depth = minDepth;
	}

	const getParentId = () => {
		if ( depth === 0 || ! previousItem ) {
			return null;
		}

		if ( depth === previousItem.depth ) {
			return previousItem.parentId;
		}

		if ( depth > previousItem.depth ) {
			return previousItem.id;
		}

		const ancestor = newItems
			.slice( 0, overIndex )
			.reverse()
			.find( ( item ) => item.depth === depth );

		return ancestor ? ancestor.parentId : null;
	};

	return { depth, parentId: getParentId() };
}

/**
 * Find a node and its location.
 *
 * @param {Object[]}    nodes    Nodes.
 * @param {string}      id       Id.
 * @param {Object|null} parent   Parent node.
 * @return {{node:Object, parent:?Object, index:number, siblings:Object[]}|null} Location.
 */
export function findNode( nodes, id, parent = null ) {
	for ( let index = 0; index < nodes.length; index++ ) {
		const node = nodes[ index ];

		if ( node.id === id ) {
			return { node, parent, index, siblings: nodes };
		}

		const found = findNode( node.children || [], id, node );

		if ( found ) {
			return found;
		}
	}

	return null;
}

/**
 * Replace one node via an updater.
 *
 * @param {Object[]} nodes   Nodes.
 * @param {string}   id      Id.
 * @param {Function} updater ( node ) => node.
 * @return {Object[]} New nodes.
 */
export function updateNode( nodes, id, updater ) {
	return nodes.map( ( node ) => {
		if ( node.id === id ) {
			return updater( node );
		}

		if ( node.children && node.children.length ) {
			const children = updateNode( node.children, id, updater );

			if ( children !== node.children ) {
				return { ...node, children };
			}
		}

		return node;
	} );
}

/**
 * Remove a node.
 *
 * @param {Object[]} nodes Nodes.
 * @param {string}   id    Id.
 * @return {Object[]} New nodes.
 */
export function removeNode( nodes, id ) {
	return nodes
		.filter( ( node ) => node.id !== id )
		.map( ( node ) =>
			node.children && node.children.length ? { ...node, children: removeNode( node.children, id ) } : node
		);
}

/**
 * Insert a node into a parent (null = top level) at an index.
 *
 * @param {Object[]}    nodes    Nodes.
 * @param {string|null} parentId Parent id.
 * @param {number}      index    Index (clamped).
 * @param {Object}      newNode  Node to insert.
 * @return {Object[]} New nodes.
 */
export function insertNode( nodes, parentId, index, newNode ) {
	if ( ! parentId ) {
		const copy = [ ...nodes ];
		copy.splice( Math.max( 0, Math.min( index, copy.length ) ), 0, newNode );
		return copy;
	}

	return updateNode( nodes, parentId, ( parent ) => ( {
		...parent,
		children: insertNode( parent.children, null, index, newNode ),
	} ) );
}

/**
 * Move a node to another parent/index.
 *
 * @param {Object[]}    nodes    Nodes.
 * @param {string}      id       Id.
 * @param {string|null} parentId New parent id.
 * @param {number}      index    New index in the parent (after removal).
 * @return {Object[]} New nodes.
 */
export function moveNode( nodes, id, parentId, index ) {
	const found = findNode( nodes, id );

	if ( ! found ) {
		return nodes;
	}

	return insertNode( removeNode( nodes, id ), parentId, index, found.node );
}

/**
 * Index path of a node, used to keep the selection across reloads.
 *
 * @param {Object[]} nodes Nodes.
 * @param {string}   id    Id.
 * @return {number[]|null} Path.
 */
export function pathOf( nodes, id ) {
	for ( let index = 0; index < nodes.length; index++ ) {
		if ( nodes[ index ].id === id ) {
			return [ index ];
		}

		const sub = pathOf( nodes[ index ].children || [], id );

		if ( sub ) {
			return [ index, ...sub ];
		}
	}

	return null;
}

/**
 * Node at an index path.
 *
 * @param {Object[]} nodes Nodes.
 * @param {number[]} path  Path.
 * @return {Object|null} Node.
 */
export function nodeAtPath( nodes, path ) {
	let level = nodes;
	let node = null;

	for ( const index of path || [] ) {
		node = level[ index ];

		if ( ! node ) {
			return null;
		}

		level = node.children || [];
	}

	return node;
}
