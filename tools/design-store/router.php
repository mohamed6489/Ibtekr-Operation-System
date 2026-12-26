<?php
// the built-in server's rewrite rules — never as root, and never outside the site's folder
if ( function_exists( 'posix_getuid' ) && 0 === posix_getuid() ) { http_response_code( 500 ); exit( "router.php: the PHP server must not run as root\n" ); }
$_SERVER['HTTPS'] = 'on';
$root = realpath( $_SERVER['DOCUMENT_ROOT'] );
$uri  = (string) parse_url( $_SERVER['REQUEST_URI'], PHP_URL_PATH );
$path = rawurldecode( $uri );
// a path that walks up, or carries a null, is not the site's to serve — whatever it would have resolved to
if ( false === $root || '' === $uri || false !== strpos( $path, "\0" ) || preg_match( '#(^|/)\.\.(/|$)#', $path ) ) { http_response_code( 400 ); exit( "bad path\n" ); }
$p = realpath( $root . $path );
if ( false === $p ) { // nothing there: WordPress's own front controller decides (pretty links)
	$_SERVER['SCRIPT_NAME'] = '/index.php'; chdir( $root ); require $root . '/index.php'; return true;
}
if ( $p !== $root && 0 !== strpos( $p, rtrim( $root, '/' ) . '/' ) ) { http_response_code( 404 ); exit( "not found\n" ); } // a symlink out of the folder
if ( is_dir( $p ) && is_file( rtrim( $p, '/' ) . '/index.php' ) && '/' !== $path ) { $_SERVER['SCRIPT_NAME'] = rtrim( $path, '/' ) . '/index.php'; chdir( $p ); require rtrim( $p, '/' ) . '/index.php'; return true; }
if ( is_file( $p ) ) return false;
$_SERVER['SCRIPT_NAME'] = '/index.php'; chdir( $root ); require $root . '/index.php';
