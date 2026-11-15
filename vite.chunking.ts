export const vendorChunkOutput = {
  codeSplitting: {
    groups: [
      {
        name: "vendor-three",
        test: /[\\/]node_modules[\\/]three[\\/]/,
        priority: 20,
      },
      {
        name: "vendor-react",
        test: /[\\/]node_modules[\\/](?:react|react-dom|scheduler)[\\/]/,
        priority: 15,
      },
    ],
  },
};
