#!/usr/bin/env node
/**
 * Applies npm-package-tools to an npm package repository, new or existing.
 *
 *   node bin/sync.mjs <package-dir> [--dry-run] [--brand-kit <dir>]
 *
 * - Creates `.npm-package-tools.json` (Node.js versions and runners) if missing.
 * - Replaces managed files (templates/managed), filling in placeholders.
 * - Lists workflows the tooling replaces, for you to delete.
 * - Creates `.brand-kit.json` from package.json if it's missing, then runs
 *   brand-kit's sync for the community files and licence. brand-kit defaults
 *   to `../brand-kit`.
 *
 * Run it again at any time to pick up tooling updates.
 */
import fs from 'node:fs';
import path from 'node:path';
import { execFileSync, execSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const toolsDir = path.dirname( path.dirname( fileURLToPath( import.meta.url ) ) );
const args = process.argv.slice( 2 );
const dryRun = args.includes( '--dry-run' );
const brandKitFlag = args.indexOf( '--brand-kit' );
const target = args.find( ( arg, i ) => ! arg.startsWith( '--' ) && ( -1 === brandKitFlag || i !== brandKitFlag + 1 ) );

if ( ! target || ! fs.existsSync( path.join( target, 'package.json' ) ) ) {
	console.error( 'Usage: node bin/sync.mjs <package-dir> [--dry-run] [--brand-kit <dir>]\nThe directory needs a package.json.' );
	process.exit( 1 );
}

const root = path.resolve( target );
const changes = { created: [], updated: [] };
const readJson = ( file ) => JSON.parse( fs.readFileSync( file, 'utf8' ) );
const exists = ( file ) => fs.existsSync( path.join( root, file ) );
const pkg = readJson( path.join( root, 'package.json' ) );

function write( file, content, kind ) {
	const full = path.join( root, file );
	const current = fs.existsSync( full ) ? fs.readFileSync( full, 'utf8' ) : null;
	if ( current === content ) {
		return;
	}
	changes[ null === current ? 'created' : 'updated' ].push( `${ file }${ kind ? ` (${ kind })` : '' }` );
	if ( ! dryRun ) {
		fs.mkdirSync( path.dirname( full ), { recursive: true } );
		fs.writeFileSync( full, content );
	}
}

// 1. Package config.
// Current Node.js LTS lines, oldest first.
const lts = [ 20, 22, 24 ];

// The LTS lines that satisfy the lowest major in engines.node.
function nodeVersions() {
	const min = Number( String( pkg.engines?.node || '' ).match( /(\d+)/ )?.[ 1 ] || 0 );
	const versions = lts.filter( ( major ) => major >= min );
	return ( versions.length ? versions : [ lts.at( -1 ) ] ).map( String );
}

const configFile = path.join( root, '.npm-package-tools.json' );
let config;
if ( fs.existsSync( configFile ) ) {
	config = readJson( configFile );
} else {
	config = { nodeVersions: nodeVersions(), os: [ 'ubuntu-latest' ] };
	write( '.npm-package-tools.json', JSON.stringify( config, null, '\t' ) + '\n', 'detected; please review' );
}

function repoFromGit() {
	try {
		const url = execSync( 'git remote get-url origin', { cwd: root, stdio: [ 'ignore', 'pipe', 'ignore' ] } ).toString().trim();
		const match = url.match( /github\.com[:/](.+?)(?:\.git)?$/ );
		return match ? match[ 1 ] : null;
	} catch {
		return null;
	}
}

// The branch CI runs on: asks the remote first, since a clone's origin/HEAD goes stale after a rename.
function defaultBranchFromGit() {
	const opts = { cwd: root, stdio: [ 'ignore', 'pipe', 'ignore' ], timeout: 15000 };
	let local = null;
	try {
		local = execSync( 'git symbolic-ref --short refs/remotes/origin/HEAD', opts ).toString().trim().replace( /^origin\//, '' ) || null;
	} catch {}
	try {
		const out = execSync( 'git ls-remote --symref origin HEAD', opts ).toString();
		const remote = out.match( /^ref: refs\/heads\/(\S+)\s+HEAD/m )?.[ 1 ];
		if ( remote ) {
			if ( local && local !== remote ) {
				console.warn( `Note: origin's default branch is ${ remote }, but this clone has ${ local }. Fix with: git remote set-head origin -a` );
			}
			return remote;
		}
	} catch {}
	return local;
}

const repo = config.repo || repoFromGit() || `OWNER/${ pkg.name }`;
const vars = {
	name: pkg.name,
	repo,
	defaultBranch: config.defaultBranch || defaultBranchFromGit() || 'main',
	nodeVersions: JSON.stringify( ( config.nodeVersions || nodeVersions() ).map( String ) ),
	os: JSON.stringify( config.os || [ 'ubuntu-latest' ] ),
};
const fill = ( content ) => content.replace( /\{\{(\w+)\}\}/g, ( match, key ) => ( key in vars ? vars[ key ] : match ) );

function listFiles( dir, base = dir ) {
	return fs.readdirSync( dir, { withFileTypes: true } ).flatMap( ( entry ) => {
		const full = path.join( dir, entry.name );
		return entry.isDirectory() ? listFiles( full, base ) : [ path.relative( base, full ) ];
	} );
}

// 2. Managed files: always replaced.
for ( const file of listFiles( path.join( toolsDir, 'templates/managed' ) ) ) {
	write( file, fill( fs.readFileSync( path.join( toolsDir, 'templates/managed', file ), 'utf8' ) ), 'managed' );
}

// 3. Workflows the tooling replaces. CodeQL default setup replaces codeql.yml.
const managedWorkflows = fs.readdirSync( path.join( toolsDir, 'templates/managed/.github/workflows' ) );
const obsolete = exists( '.github/workflows' )
	? fs.readdirSync( path.join( root, '.github/workflows' ) )
		.filter( ( file ) => ! managedWorkflows.includes( file ) )
		.map( ( file ) => `.github/workflows/${ file }${ /^codeql\.ya?ml$/.test( file ) ? ' (setup-repo turns on CodeQL default setup)' : ' (not managed; delete if it duplicates CI or Release)' }` )
	: [];

// 4. brand-kit: product details, then the community files and licence.
// "Name <email> (url)" or { name, url }.
function author() {
	if ( pkg.author && 'object' === typeof pkg.author ) {
		return { name: pkg.author.name || '', url: pkg.author.url || '' };
	}
	const text = String( pkg.author || '' );
	return { name: text.replace( /<[^>]*>|\([^)]*\)/g, '' ).trim(), url: text.match( /\(([^)]+)\)/ )?.[ 1 ] || '' };
}

// GitHub topics: lowercase letters, numbers and hyphens, at most 20.
function topics() {
	const fromKeywords = ( pkg.keywords || [] )
		.map( ( keyword ) => keyword.toLowerCase().trim().replace( /\s+/g, '-' ) )
		.filter( ( topic ) => /^[a-z0-9][a-z0-9-]{0,49}$/.test( topic ) );
	return [ ...new Set( [ 'npm-package', ...fromKeywords ] ) ].slice( 0, 20 );
}

if ( ! exists( '.brand-kit.json' ) ) {
	const brand = {
		name: pkg.name,
		platform: 'npm',
		description: pkg.description || '',
		tagline: '',
		author: author(),
		homepage: pkg.homepage || `https://www.npmjs.com/package/${ pkg.name }`,
		topics: topics(),
		license: pkg.license || 'MIT',
	};
	write( '.brand-kit.json', JSON.stringify( brand, null, '\t' ) + '\n', 'detected; add a tagline and review' );
}

const brandKit = path.resolve( -1 !== brandKitFlag ? args[ brandKitFlag + 1 ] : process.env.BRAND_KIT || path.join( toolsDir, '../brand-kit' ) );
const brandKitSync = path.join( brandKit, 'bin/sync.mjs' );
const brandKitFound = fs.existsSync( brandKitSync );
if ( ! brandKitFound ) {
	console.warn( `brand-kit not found at ${ brandKit }; skipped the community files.\nClone it next to npm-package-tools: git clone https://github.com/trunkcode/brand-kit.git\n` );
}

// Report.
console.log( `${ dryRun ? 'Dry run for' : 'Synced' } ${ pkg.name } (${ root })\n` );
for ( const [ label, list ] of [ [ 'Created', changes.created ], [ 'Updated', changes.updated ] ] ) {
	if ( list.length ) {
		console.log( `${ label }:\n${ list.map( ( file ) => `  ${ file }` ).join( '\n' ) }\n` );
	}
}
if ( obsolete.length ) {
	console.log( `Replaced by npm-package-tools; review and delete:\n${ obsolete.map( ( file ) => `  ${ file }` ).join( '\n' ) }\n` );
}
// In a dry run, .brand-kit.json may not exist yet.
if ( brandKitFound && exists( '.brand-kit.json' ) ) {
	execFileSync( process.execPath, [ brandKitSync, root, ...( dryRun ? [ '--dry-run' ] : [] ) ], { stdio: 'inherit' } );
}
console.log( 'Next: review the changes, then commit. Before the first release, set up trusted publishing (see docs/releasing.md).' );
