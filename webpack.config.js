const path = require('path');
const HtmlWebpackPlugin = require('html-webpack-plugin');
const MiniCssExtractPlugin = require('mini-css-extract-plugin');
const CopyWebpackPlugin = require('copy-webpack-plugin');
const CssMinimizerPlugin = require('css-minimizer-webpack-plugin');
const fs = require('fs');
const { DefinePlugin } = require('webpack');
const { execFileSync } = require('child_process');

function releaseId() {
  if (process.env.VERCEL_GIT_COMMIT_SHA) return process.env.VERCEL_GIT_COMMIT_SHA;
  try { return execFileSync('git', ['rev-parse', 'HEAD'], { encoding: 'utf8' }).trim(); }
  catch { return 'local'; }
}

// Records the files of each named chunk group (e.g. "home", the landing page)
// in build/client-assets.json, outside dist/ so it is never deployed.
// scripts/prerender_routes.mjs reads it to put the landing page's stylesheets
// and script preloads in the HTML, next to the prerendered markup that needs them.
class ChunkGroupAssetsPlugin {
  apply(compiler) {
    compiler.hooks.done.tap('ChunkGroupAssetsPlugin', (stats) => {
      const { namedChunkGroups = {} } = stats.toJson({ all: false, chunkGroups: true });
      const out = {};
      for (const [name, group] of Object.entries(namedChunkGroups)) {
        out[name] = group.assets.map((a) => a.name).filter((f) => /\.(js|css)$/.test(f));
      }
      const dir = path.resolve(__dirname, 'build');
      fs.mkdirSync(dir, { recursive: true });
      fs.writeFileSync(path.join(dir, 'client-assets.json'), JSON.stringify(out, null, 2));
    });
  }
}

module.exports = {
  entry: './src/index.tsx',
  output: {
    path: path.resolve(__dirname, 'dist'),
    filename: 'js/[name].[contenthash].js',
    clean: true,
    publicPath: '/'
  },
  module: {
    rules: [
      {
        test: /\.(js|jsx|ts|tsx)$/,
        exclude: /node_modules/,
        use: {
          loader: 'babel-loader',
          options: {
            presets: [
              '@babel/preset-env',
              ['@babel/preset-react', { runtime: 'automatic' }],
              '@babel/preset-typescript'
            ],
            plugins: [
              '@babel/plugin-transform-runtime'
            ]
          }
        }
      },
      {
        test: /\.css$/,
        use: [
          MiniCssExtractPlugin.loader,
          {
            loader: 'css-loader',
            options: {
              // Leave root-absolute url(/assets/…) references (self-hosted
              // fonts) untouched — they're served verbatim from public/,
              // which CopyPlugin mirrors into dist/.
              url: { filter: (url) => !url.startsWith('/assets/') },
            },
          },
          'postcss-loader'
        ]
      },
      {
        test: /\.(png|jpg|gif|svg)$/i,
        type: 'asset/resource'
      }
    ]
  },
  resolve: {
    extensions: ['.tsx', '.ts', '.jsx', '.js']
  },
  plugins: [
    new DefinePlugin({ 'process.env.EDLIGHT_RELEASE': JSON.stringify(releaseId()) }),
    new HtmlWebpackPlugin({
      // No `favicon` option: it appended <link rel="icon" href="/logo.png">
      // after the template's own favicon set, and browsers take the last icon,
      // so every first visit downloaded the 63 KB 500px logo as a tab icon.
      template: './src/index.html',
    }),
    new ChunkGroupAssetsPlugin(),
    new MiniCssExtractPlugin({
      filename: 'css/[name].[contenthash].css',
      // The shared blocks (Home.css, MySchoolCard.css, ExamCountdown.css) are
      // imported by several lazy pages in different orders; every rule in them
      // is class-scoped, so order between chunks carries no meaning and the
      // "Conflicting order" warning was only a dev-overlay nuisance.
      ignoreOrder: true,
    }),
    new CopyWebpackPlugin({
      patterns: [
        // Game illustrations exported from the app (one drawing on both).
        { from: 'public/art', to: 'art' },
        // Allow copying CSVs from both public_original/data (canonical) and public/data (uploaded extras)
        // If duplicates exist, later entries overwrite earlier ones.
        // The 762KB *_FULL_DETAIL_ORIGINAL.csv is never fetched at runtime -> excluded.
        // Universal/App Links manifests — must ship as real static files so
        // Vercel's filesystem pass serves them before the SPA catch-all
        // rewrite (Apple fetches with no redirects, Content-Type flexible).
        { from: 'public_original/.well-known', to: '.well-known' },
        {
          from: 'public/data',
          to: 'data',
          noErrorOnMissing: true,
          globOptions: { ignore: ['**/EdLight_All_Videos_FULL_DETAIL_ORIGINAL.csv'] },
        },
        {
          from: 'public_original/data',
          to: 'data',
          globOptions: { ignore: ['**/EdLight_All_Videos_FULL_DETAIL_ORIGINAL.csv'] },
        },
        // Assets are sourced from two folders. public/assets holds the newer /
        // uploaded extras (e.g. the program-aligned trivia deck covers
        // maths_eclair / chimie_symboles / bio_corps / anglais_vocab that only
        // live here). Copy it first; public_original/assets below is canonical
        // and overwrites any duplicates, so existing art stays byte-identical
        // while the extra files still ship.
        {
          from: 'public/assets',
          to: 'assets',
          noErrorOnMissing: true,
        },
        {
          from: 'public_original/assets',
          to: 'assets'
        },
        // NOTE: public/exam_catalog.json (26MB) is intentionally NOT copied.
        // Users load tiny per-exam files; the admin tool reconstructs the full
        // catalog on demand. It stays in public/ as the source for data scripts.
        {
          from: 'public/exam_catalog_index.json',
          to: 'exam_catalog_index.json',
          noErrorOnMissing: true
        },
        // Course-catalog snapshot (scripts/export_catalog.mjs): /courses paints
        // from this CDN file first, then revalidates against Firestore.
        {
          from: 'public/catalog.json',
          to: 'catalog.json',
          noErrorOnMissing: true
        },
        // Per-exam files: opening one exam now downloads ~30KB instead of 27MB.
        {
          from: 'public/exams',
          to: 'exams',
          noErrorOnMissing: true
        },
        // Offline revision packs (scripts/build_offline_packs.mjs): JSON only,
        // fetched on demand when a student downloads a pack, never at boot.
        {
          from: 'public/packs',
          to: 'packs',
          noErrorOnMissing: true
        },
        // PWA: service worker, manifest and icons served from the site root.
        {
          from: 'pwa',
          to: '.',
          noErrorOnMissing: true
        }
      ]
    })
  ],
  devServer: {
    historyApiFallback: true,
    hot: true,
    port: 3000,
    // Opt-in: DEV_API_PROXY=https://academy.edlight.org forwards /api to a
    // deployed backend, so pages that read the serverless routes (school
    // board, leaderboard collectives) show real data under `npm start`.
    ...(process.env.DEV_API_PROXY
      ? { proxy: [{ context: ['/api'], target: process.env.DEV_API_PROXY, changeOrigin: true, secure: true }] }
      : {}),
    static: {
      directory: path.join(__dirname, 'public')
    }
  },
  optimization: {
    // '...' keeps the default JS (terser) minimizer; add CSS minification on top.
    // Both only run in production mode, so dev output stays readable.
    minimizer: [
      '...',
      new CssMinimizerPlugin(),
    ],
    // Pull the webpack runtime into its own tiny file so the app/vendor chunk
    // hashes stay stable across deploys (returning visitors re-use cached JS).
    runtimeChunk: 'single',
    splitChunks: {
      chunks: 'all',
      // Generous request budgets so the named groups below are never merged
      // back into one another (which is what caused the duplication below).
      maxInitialRequests: 30,
      maxAsyncRequests: 30,
      cacheGroups: {
        // Firebase (~300 KB minified) is only needed by data-driven routes.
        // Forcing it into ONE named chunk stops every lazy route that touches
        // Firestore from shipping its own private copy.
        firebase: {
          test: /[\\/]node_modules[\\/]@?firebase[\\/]/,
          name: 'firebase',
          priority: 40,
          reuseExistingChunk: true,
        },
        // React core is shared by the shell and every route -> a single stable,
        // cache-friendly chunk instead of a copy duplicated into async chunks.
        react: {
          test: /[\\/]node_modules[\\/](react|react-dom|react-router|react-router-dom|scheduler)[\\/]/,
          name: 'react',
          priority: 30,
          reuseExistingChunk: true,
        },
        // i18next was being duplicated into a lazy chunk; pin it to one file.
        i18n: {
          test: /[\\/]node_modules[\\/](i18next[-\w]*|react-i18next)[\\/]/,
          name: 'i18n',
          priority: 28,
          reuseExistingChunk: true,
        },
        // react-markdown + its remark/micromark/mdast/unist/hast ecosystem is
        // heavy and used by a few routes; collapse it into one shared chunk.
        markdown: {
          test: /[\\/]node_modules[\\/](react-markdown|remark[-\w]*|micromark[-\w]*|mdast[-\w]*|unist[-\w]*|hast[-\w]*|unified|bail|trough|vfile[-\w]*|property-information|space-separated-tokens|comma-separated-tokens|decode-named-character-reference|character-entities[-\w]*|html-void-elements|zwitch|web-namespaces|is-plain-obj)[\\/]/,
          name: 'markdown',
          priority: 25,
          reuseExistingChunk: true,
        },
      },
    },
  }
};
