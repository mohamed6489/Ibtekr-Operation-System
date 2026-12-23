<?php // the built-in server's rewrite rules
$_SERVER['HTTPS'] = 'on'; $p = $_SERVER['DOCUMENT_ROOT'] . parse_url( $_SERVER['REQUEST_URI'], PHP_URL_PATH );
if ( is_dir( $p ) && is_file( rtrim( $p, '/' ) . '/index.php' ) && '/' !== parse_url( $_SERVER['REQUEST_URI'], PHP_URL_PATH ) ) { $_SERVER['SCRIPT_NAME'] = rtrim( parse_url( $_SERVER['REQUEST_URI'], PHP_URL_PATH ), '/' ) . '/index.php'; chdir( $p ); require rtrim( $p, '/' ) . '/index.php'; return true; }
if ( is_file( $p ) ) return false;
$_SERVER['SCRIPT_NAME'] = '/index.php'; chdir( $_SERVER['DOCUMENT_ROOT'] ); require $_SERVER['DOCUMENT_ROOT'] . '/index.php';
