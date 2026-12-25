// 그림을 import 할 때의 타입. 보통은 Next 가 만드는 next-env.d.ts 가 알려 주지만 그 파일은 저장소에 없어서,
// 갓 내려받아 빌드 전에 타입만 확인하는 곳(CI)에서는 여기 없으면 grain.png 를 모른다.
/// <reference types="next/image-types/global" />
