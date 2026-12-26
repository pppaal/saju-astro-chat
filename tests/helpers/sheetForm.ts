/**
 * 되돌리는 짧은 모양(COUNSELOR_FORM=sheet)의 테스트 파일이 맨 앞에 부르는 한 줄: `import '…/helpers/sheetForm'`.
 * 기본은 긴 부탁('long')이다. 스위치는 부를 때마다 읽히고, 테스트 파일마다 프로세스가 다르다.
 */
process.env.COUNSELOR_FORM = 'sheet'
