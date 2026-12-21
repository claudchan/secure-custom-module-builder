/**
 * Undo/redo history for the module document (fields, settings, title).
 *
 * Template code is deliberately kept out of this history: CodeMirror has its
 * own undo stack inside each editor.
 */
const LIMIT = 100;
const COALESCE_MS = 1000;

export const initialHistory = { past: [], present: null, future: [], lastKey: null, lastAt: 0 };

/**
 * History reducer.
 *
 * Actions:
 * - { type: 'reset', doc }
 * - { type: 'edit', updater, key? }  Same key within a second merges into one undo step.
 * - { type: 'undo' } / { type: 'redo' }
 *
 * @param {Object} state  State.
 * @param {Object} action Action.
 * @return {Object} New state.
 */
export function historyReducer( state, action ) {
	switch ( action.type ) {
		case 'reset':
			return { ...initialHistory, present: action.doc };

		case 'edit': {
			if ( ! state.present ) {
				return state;
			}

			const next = action.updater( state.present );

			if ( next === state.present ) {
				return state;
			}

			const now = Date.now();
			const coalesce = action.key && action.key === state.lastKey && now - state.lastAt < COALESCE_MS;

			return {
				past: coalesce ? state.past : [ ...state.past, state.present ].slice( -LIMIT ),
				present: next,
				future: [],
				lastKey: action.key || null,
				lastAt: now,
			};
		}

		case 'undo':
			if ( ! state.past.length ) {
				return state;
			}

			return {
				past: state.past.slice( 0, -1 ),
				present: state.past[ state.past.length - 1 ],
				future: [ state.present, ...state.future ],
				lastKey: null,
				lastAt: 0,
			};

		case 'redo':
			if ( ! state.future.length ) {
				return state;
			}

			return {
				past: [ ...state.past, state.present ],
				present: state.future[ 0 ],
				future: state.future.slice( 1 ),
				lastKey: null,
				lastAt: 0,
			};

		default:
			return state;
	}
}
